import { SidePanel, type SidePanelProps } from '@carbon/ibm-products';
import { usePrefix, useTheme } from '@carbon/react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';

import { claimPanel, releasePanel } from './onePanel';

import './index.scss';

/** The page's content, which the panel pushes aside — Carbon's `<Content>` in the app layout. */
const PAGE_CONTENT = '.cds--content';
/** From here the page has room to sit beside a panel; narrower, the panel slides over it. */
const BESIDE_PAGE_QUERY = '(min-width: 1312px)';
/**
 * IBM's panel slides over the page when its page-content selector matches nothing, but warns about
 * it, so narrow screens point it at an empty marker instead.
 */
const SLIDE_OVER_MARKER = 'data-detail-side-panel-slide-over';

/** An open menu's trigger keeps aria-expanded until its own Escape handler has re-rendered it. */
const closesOpenMenu = (target: Element): boolean =>
  target.getAttribute('aria-expanded') === 'true' &&
  (target.getAttribute('role') === 'combobox' || target.hasAttribute('aria-haspopup'));

export type DetailSidePanelProps = {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  /** md 480px (a form), lg 640px (a viewer). */
  size: 'md' | 'lg';
  className?: string;
  /** What takes focus on open; the panel's first focusable element when it matches nothing. */
  initialFocusSelector?: string;
  /** What opened the panel: focus goes back to it on close. */
  launcherRef: RefObject<HTMLElement | null>;
  /**
   * Where focus goes on close when the launcher has gone — a deleted file's tile, say: the first
   * of these selectors that matches.
   */
  fallbackFocusSelector: string | string[];
  /** While saving: the close button is disabled and Esc does nothing. */
  busy?: boolean;
  actions?: SidePanelProps['actions'];
  /** A request to close — the caller may ask first, about unsaved changes. */
  onClose: () => void;
  /** Any other key pressed inside the panel — the viewer's ←/→. */
  onKeyDown?: (event: KeyboardEvent) => void;
  testId?: string;
  children: ReactNode;
};

/**
 * A non-modal side panel on Carbon for IBM Products' SidePanel (`slideIn`): no overlay and no focus
 * trap, the page stays usable beside it. Where the page has room it is pushed aside; on narrower
 * screens the panel slides over part of it.
 *
 * <p>Rendered into the document body, so it belongs to the page rather than to the tab that opened
 * it: a hidden tab panel would hide it with itself.
 *
 * <p>One panel at a time: one asked to open while another is open waits until that one has closed
 * (see onePanel.ts).
 *
 * <p>IBM's panel leaves Esc and the first focus to the caller when it slides in, so this does
 * both: Esc from inside the panel asks to close (not while a menu or a dialog above it takes it),
 * focus moves into the panel on open, and back to what opened it on close.
 */
const DetailSidePanel = ({
  open,
  title,
  subtitle,
  size,
  className,
  initialFocusSelector,
  launcherRef,
  fallbackFocusSelector,
  busy = false,
  actions,
  onClose,
  onKeyDown: onOtherKey,
  testId,
  children,
}: DetailSidePanelProps) => {
  const prefix = usePrefix();
  const { theme = 'white' } = useTheme();
  const [besidePage, setBesidePage] = useState(
    () => window.matchMedia?.(BESIDE_PAGE_QUERY).matches ?? true,
  );
  const panelRef = useRef<HTMLDivElement>(null);

  // Its turn: shown once no other panel is open, or the open one has closed for it.
  const [shown, setShown] = useState(false);
  const latest = useRef({ busy, onClose });
  latest.current = { busy, onClose };
  useLayoutEffect(() => {
    if (!open) return undefined;
    const panel = {
      requestClose: () => {
        if (!latest.current.busy) latest.current.onClose();
      },
      busy: () => latest.current.busy,
      show: () => setShown(true),
    };
    claimPanel(panel);
    return () => {
      setShown(false);
      releasePanel(panel);
    };
  }, [open]);
  const visible = open && shown;

  useEffect(() => {
    const query = window.matchMedia?.(BESIDE_PAGE_QUERY);
    if (!query) return undefined;
    const update = () => setBesidePage(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  // Its own first focus, so the panel's opening animation cannot take it back.
  useEffect(() => {
    if (!visible) return undefined;
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      const target =
        (initialFocusSelector && panel.querySelector<HTMLElement>(initialFocusSelector)) ||
        panel.querySelector<HTMLElement>(
          '.c4p--side-panel__inner-content :is(button, [href], input, select, textarea):not([disabled])',
        ) ||
        panel.querySelector<HTMLElement>('.c4p--side-panel__close-button');
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, initialFocusSelector]);

  // Back to what opened the panel once it closes — or unmounts, as it does when the other panel
  // takes its place. Read when it closes: the launcher and fallback can change while it is open.
  const fallbackRef = useRef(fallbackFocusSelector);
  fallbackRef.current = fallbackFocusSelector;
  useEffect(() => {
    if (!visible) return undefined;
    return () => {
      requestAnimationFrame(() => {
        // The launcher as it is now, on purpose: another tile may have opened the panel since.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        const launcher = launcherRef.current;
        if (launcher?.isConnected) {
          launcher.focus();
          return;
        }
        const fallbacks = [fallbackRef.current].flat();
        for (const selector of fallbacks) {
          const target = document.querySelector<HTMLElement>(selector);
          if (target) {
            target.focus();
            return;
          }
        }
      });
    };
  }, [visible, launcherRef]);

  // The close icon has no prop to disable it, so it is disabled here while a save runs.
  useEffect(() => {
    if (!visible || !busy) return undefined;
    const closeButton = panelRef.current?.querySelector<HTMLButtonElement>(
      '.c4p--side-panel__close-button',
    );
    if (!closeButton) return undefined;
    closeButton.disabled = true;
    return () => {
      closeButton.disabled = false;
    };
  }, [visible, busy]);

  // The keys pressed in the panel's own controls, heard as they pass the panel's wrapper — native
  // listeners, set up here, as the wrapper is not a control of its own.
  const hostRef = useRef<HTMLDivElement>(null);
  const keys = useRef({ busy, onClose, onOtherKey });
  keys.current = { busy, onClose, onOtherKey };
  useEffect(() => {
    const host = hostRef.current;
    if (!visible || !host) return undefined;
    const requestClose = () => {
      if (!keys.current.busy) keys.current.onClose();
    };
    /** The element an Esc came from, when it is the panel's to take: not from a dialog above it. */
    const escapeTarget = (event: KeyboardEvent): Element | null => {
      const target = event.target;
      return event.key === 'Escape' &&
        !event.defaultPrevented &&
        target instanceof Element &&
        panelRef.current?.contains(target) &&
        !target.closest('[role="dialog"], [role="alertdialog"]')
        ? target
        : null;
    };
    // Carbon's ListBox stops an Esc from bubbling even when its menu is closed: caught on the way
    // down, before it gets there.
    const onCapture = (event: KeyboardEvent) => {
      const target = escapeTarget(event);
      if (
        target?.getAttribute('role') !== 'combobox' ||
        target.getAttribute('aria-expanded') !== 'false'
      ) {
        return;
      }
      event.stopPropagation();
      requestClose();
    };
    // Esc closes from the panel's own fields, but not when it closes a menu there.
    const onBubble = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        keys.current.onOtherKey?.(event);
        return;
      }
      const target = escapeTarget(event);
      if (!target || closesOpenMenu(target)) return;
      event.stopPropagation();
      requestClose();
    };
    host.addEventListener('keydown', onCapture, true);
    host.addEventListener('keydown', onBubble);
    return () => {
      host.removeEventListener('keydown', onCapture, true);
      host.removeEventListener('keydown', onBubble);
    };
  }, [visible]);

  useLayoutEffect(() => {
    // IBM pushes the page aside with inline styles. Only the panel that pushed it restores them,
    // on close or when it moves over the page, so a closing panel cannot undo an opening one.
    if (!visible || !besidePage) return undefined;
    const content = document.querySelector<HTMLElement>(PAGE_CONTENT);
    return () => {
      content?.style.removeProperty('margin-inline-end');
      content?.style.removeProperty('inline-size');
      content?.style.removeProperty('transition');
    };
  }, [visible, besidePage]);

  if (!visible) return null;

  const requestClose = () => {
    if (!busy) onClose();
  };

  return createPortal(
    // Portalled out of the app's <Theme> wrapper, so it takes the same theme class here: without
    // it the panel would read the :root tokens rather than the theme the rest of the page uses.
    <div
      className={`detail-side-panel-host ${prefix}--${theme}`}
      ref={hostRef}
      data-testid={testId}
    >
      {!besidePage && <span hidden {...{ [SLIDE_OVER_MARKER]: '' }} />}
      <SidePanel
        ref={panelRef}
        open
        title={title}
        subtitle={subtitle}
        size={size}
        className={[
          'detail-side-panel',
          besidePage ? undefined : 'detail-side-panel--over-page',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        slideIn
        selectorPageContent={besidePage ? PAGE_CONTENT : `[${SLIDE_OVER_MARKER}]`}
        preventCloseOnClickOutside
        animateTitle={false}
        closeIconDescription="Close"
        // The footer uses standard buttons; the stylesheet sizes them to md.
        actions={actions?.map((action) => ({ ...action, isExpressive: false }))}
        onRequestClose={requestClose}
      >
        {children}
      </SidePanel>
    </div>,
    document.body,
  );
};

export default DetailSidePanel;
