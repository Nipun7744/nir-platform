'use client';

import { useEffect } from 'react';
import { useLocale } from 'next-intl';
import { HAS_ASCII_DIGIT, toBanglaDigits } from '@/lib/digits';

// Text that must keep ASCII digits: form fields (the value is what gets submitted), code, and
// anything a component opts out with `data-latin-digits` (e.g. an ID or code meant to be copied).
const SKIP = 'script,style,noscript,textarea,input,select,code,pre,kbd,samp,[contenteditable],[data-latin-digits]';

// Text nodes this component changed, with their original text. When the site switches back to
// English without a full reload, React keeps text nodes whose content didn't change, so they would
// stay Bangla; on cleanup each one still showing our converted text is put back.
const changed = new Map<Text, { original: string; converted: string }>();

function convert(node: Text) {
  const text = node.nodeValue;
  if (!text || !HAS_ASCII_DIGIT.test(text)) return;
  if (node.parentElement?.closest(SKIP)) return;
  const next = toBanglaDigits(text);
  if (next === text) return;
  changed.set(node, { original: text, converted: next });
  node.nodeValue = next;
}

function restoreAll() {
  changed.forEach(({ original, converted }, node) => {
    if (node.isConnected && node.nodeValue === converted) node.nodeValue = original;
  });
  changed.clear();
}

function convertTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return convert(root as Text);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) convert(n as Text);
}

/**
 * On the Bangla site, shows every digit on the page as a Bangla digit (০–৯), including digits
 * in API data, counts, dates, charts and text that changes later (counters, live updates).
 * It edits the rendered text nodes, so components don't each need to format their own digits.
 *
 * It starts only after React has hydrated the server HTML (converting first would make the
 * server and client text differ), so on a full page load the digits switch a moment after the
 * page appears. Client-side navigation and updates are converted as they happen.
 */
export function BanglaDigits() {
  const locale = useLocale();

  useEffect(() => {
    if (locale !== 'bn') return;

    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'characterData') convert(r.target as Text);
        else r.addedNodes.forEach(convertTree);
      }
    });

    // Wait a frame and a task so React finishes hydrating streamed Suspense boundaries first.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        convertTree(document.body);
        observer.observe(document.body, { childList: true, characterData: true, subtree: true });
      }, 0);
    });

    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      observer.disconnect();
      restoreAll();
    };
  }, [locale]);

  return null;
}
