/** A short pulse of the phone's motor. Desktop, jsdom and any WebView without a vibrator do nothing. */
type Pulse = "tick" | "pick" | "drop";

const LENGTH: Record<Pulse, number> = { tick: 6, pick: 12, drop: 8 };

export function haptic(pulse: Pulse) {
  // Vibrate is a user-gesture API, so it is called straight from the handler that received the touch.
  navigator.vibrate?.(LENGTH[pulse]);
}
