import type { KeyboardEvent } from "react";

/**
 * True on the Enter that confirms an IME candidate (Chinese, Japanese, Korean input).
 *
 * Every custom Enter handler in the app asks this first: acting on a composing Enter saves or submits text the
 * person was still mid-way through converting, which is how a renamed task ends up as half a word.
 *
 * `isComposing` is the standard signal. Safari clears it before the confirming keydown arrives (WebKit bug 165004)
 * and reports that keystroke as keyCode 229 (VK_PROCESSKEY) instead, so both are checked.
 */
export const composing = (e: KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229;
