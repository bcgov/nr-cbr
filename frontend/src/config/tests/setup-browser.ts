import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { page } from 'vitest/browser';

afterEach(async () => {
  cleanup(); // In case you use React Testing Library with Playwright
  // Back to the default window, Playwright's 414×896: a test that widens it for a layout check must
  // not hand the next test file a layout it was not written for.
  await page.viewport(414, 896);
});

// Mock scrollIntoView if your tests rely on it
if (typeof window !== 'undefined' && window.HTMLElement?.prototype) {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
}

// Provide a mock matchMedia if your components rely on it
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = () => ({
    matches: false,
    media: '',
    onchange: null,
    addListener: vi.fn(), // Legacy method
    removeListener: vi.fn(), // Legacy method
    addEventListener: vi.fn(), // Modern method
    removeEventListener: vi.fn(), // Modern method
    dispatchEvent: vi.fn(),
  });
}
