package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.configuration.ObjectStorageProperties;
import java.net.URI;
import java.util.Base64;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

/**
 * The documents and photos' files in the NRS object store — a bucket of bytes, nothing more.
 *
 * <p>Oracle stays the index: {@code CROSSING_STRUCTURE_FILE_DETAIL} says what a file is and whose,
 * and the object's key is computed from its {@code FILE_ID} by {@link #fileKey}. Nothing lists the
 * bucket to find a file. One client is built at startup and closed on shutdown, rather than one
 * per call.
 *
 * <p>Only a missing object is "not there". Any other failure — the gateway down, a bad key or
 * signature — propagates: reading every failure as missing would serve a not-yet-migrated file's
 * empty BLOB in its place.
 */
@Service
public class ObjectStorageService implements DisposableBean {

  private static final Logger log = LoggerFactory.getLogger(ObjectStorageService.class);

  /** Every document's object, structure's and inspection's alike — see {@link #fileKey}. */
  private static final String FILE_PREFIX = "docs/";

  private final String bucket;
  /** Null when {@code cbr.object-storage} is not set, as locally. */
  private final S3Client client;

  public ObjectStorageService(ObjectStorageProperties properties) {
    this.bucket = properties.bucket();
    if (properties.configured()) {
      this.client = client(properties);
      // Configured, not where: the bucket's name and host stay out of the log.
      log.info("Object storage is configured");
    } else {
      this.client = null;
      log.warn("Object storage is not configured (cbr.object-storage); document files are "
          + "unavailable");
    }
  }

  /**
   * The object key for a document's file: {@code docs/<FILE_ID>}. <b>The single definition</b> —
   * the upload, the download, the deletes and the BLOB migration all resolve their key here.
   *
   * <p>They must agree exactly: a migration writing to a key the download never reads would pass
   * its own checks and leave every old file unopenable.
   */
  public static String fileKey(long fileId) {
    return FILE_PREFIX + fileId;
  }

  /**
   * The object key for a photo's thumbnail: {@code thumbs/<FILE_ID>} — made from the file the first
   * time a tile asks for it, and deleted with the file.
   */
  public static String thumbnailKey(long fileId) {
    return "thumbs/" + fileId;
  }

  /** Stores {@code content} at {@code key}, replacing any object there. */
  public void putObject(String key, String contentType, byte[] content) {
    // The Content-Type is signed: it must be a real media type, not legacy's MIME code or its
    // description, or the gateway answers 403.
    client().putObject(
        builder -> builder.bucket(bucket).key(key).contentType(contentType),
        RequestBody.fromBytes(content));
  }

  /**
   * Stores {@code content} at {@code key} with its MD5 as {@code Content-MD5}, and returns the
   * stored object's ETag as the gateway sent it (quoted).
   *
   * <p>The gateway refuses a body whose MD5 differs from the header, so a corrupted upload is never
   * stored; and for a single-part upload the ETag is the MD5 of what it stored, which lets the
   * caller check the copy end to end. The BLOB copy uses this.
   *
   * @param md5 the MD5 digest of {@code content} (16 bytes, not hex)
   */
  public String putObjectWithMd5(String key, String contentType, byte[] content, byte[] md5) {
    return client().putObject(
        builder -> builder.bucket(bucket).key(key).contentType(contentType)
            .contentMD5(Base64.getEncoder().encodeToString(md5)),
        RequestBody.fromBytes(content)).eTag();
  }

  /** The object's bytes; {@link NoSuchKeyException} when there is none. */
  public byte[] getObjectBytes(String key) {
    return client().getObjectAsBytes(builder -> builder.bucket(bucket).key(key)).asByteArray();
  }

  /**
   * The object's bytes, or empty when there is none — the download's one round trip.
   */
  public Optional<byte[]> getObjectBytesIfPresent(String key) {
    try {
      return Optional.of(getObjectBytes(key));
    } catch (NoSuchKeyException missing) {
      return Optional.empty();
    }
  }

  /** Whether the object is there, without fetching it — the migration's "already done?". */
  public boolean objectExists(String key) {
    try {
      client().headObject(builder -> builder.bucket(bucket).key(key));
      return true;
    } catch (NoSuchKeyException missing) {
      return false;
    }
  }

  /**
   * The object's ETag as the gateway sends it (quoted), without fetching it; empty when there is
   * no object. The BLOB copy's "already copied?": for a single-part upload the ETag is the MD5 of
   * the bytes.
   */
  public Optional<String> objectEtag(String key) {
    try {
      return Optional.ofNullable(
          client().headObject(builder -> builder.bucket(bucket).key(key)).eTag());
    } catch (NoSuchKeyException missing) {
      return Optional.empty();
    }
  }

  /** Deletes the object; nothing happens when there is none. */
  public void deleteObject(String key) {
    client().deleteObject(builder -> builder.bucket(bucket).key(key));
  }

  /**
   * Deletes the objects once the transaction deleting their rows commits — at once when there is
   * none. Rows first: an object left behind by a failed delete is harmless and logged, a row whose
   * object is gone is a document that cannot be opened.
   */
  public void deleteAfterCommit(Collection<String> keys) {
    if (keys.isEmpty()) {
      return;
    }
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      keys.forEach(this::deleteQuietly);
      return;
    }
    List<String> deleted = List.copyOf(keys);
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCommit() {
        deleted.forEach(ObjectStorageService.this::deleteQuietly);
      }
    });
  }

  /**
   * Deletes the object just put if the transaction storing its row rolls back, so a row that was
   * never saved leaves no object behind.
   */
  public void deleteOnRollback(String key) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCompletion(int status) {
        if (status == STATUS_ROLLED_BACK) {
          deleteQuietly(key);
        }
      }
    });
  }

  /** After the rows are settled, a failed delete only leaves an orphan: logged, not thrown. */
  private void deleteQuietly(String key) {
    try {
      deleteObject(key);
    } catch (RuntimeException failed) {
      log.error("Object {} could not be deleted and is orphaned in the bucket", key, failed);
    }
  }

  @Override
  public void destroy() {
    if (client != null) {
      client.close();
    }
  }

  private S3Client client() {
    if (client == null) {
      throw new IllegalStateException(
          "Object storage is not configured: set OBJECT_STORAGE_HOST, OBJECT_STORAGE_BUCKET, "
              + "OBJECT_STORAGE_ACCESS_KEY and OBJECT_STORAGE_SECRET_KEY");
    }
    return client;
  }

  static S3Client client(ObjectStorageProperties properties) {
    return S3Client.builder()
        // The gateway ignores the region, but SigV4 signs one.
        .region(Region.US_EAST_1)
        .endpointOverride(URI.create(properties.host()))
        // host/bucket/key, not bucket.host/key: the gateway has no per-bucket hostnames.
        .forcePathStyle(true)
        // AWS SDK 2.30+ adds CRC32 checksums and aws-chunked trailers to every request by default.
        // The NRS gateway rejects them with a 400 "Content-SHA256 did not match", so send and check
        // checksums only where an operation requires one.
        .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
        .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
        .credentialsProvider(StaticCredentialsProvider.create(
            AwsBasicCredentials.create(properties.accessKey(), properties.secretKey())))
        .build();
  }
}
