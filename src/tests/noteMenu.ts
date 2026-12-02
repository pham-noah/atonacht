import { fireEvent, screen } from "@testing-library/react";

/**
 * A note's history, rename, pin and trash all live behind one button in its bar, so every test that reaches any of
 * them opens that menu first.
 */
export async function openNoteMenu() {
  fireEvent.click(await screen.findByRole("button", { name: "Note options" }));
}
