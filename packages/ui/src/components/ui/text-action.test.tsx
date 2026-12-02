// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextAction } from "./text-action";

afterEach(cleanup);

describe("TextAction", () => {
  it("is a button in the action tone by default", () => {
    const onClick = vi.fn();
    render(<TextAction onClick={onClick}>Add estimate</TextAction>);
    const button = screen.getByRole("button", { name: "Add estimate" });
    expect(button.getAttribute("type")).toBe("button");
    expect(button.className).toContain("text-action");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("has a muted tone for empty-value prompts", () => {
    render(<TextAction tone="muted">Add a description</TextAction>);
    expect(screen.getByRole("button", { name: "Add a description" }).className).toContain(
      "text-muted",
    );
  });

  it("puts the text straight in the button by default", () => {
    render(<TextAction>Add estimate</TextAction>);
    const button = screen.getByRole("button", { name: "Add estimate" });
    expect(button.querySelector('[data-slot="text-action-frame"]')).toBeNull();
    expect(button.className).toContain("hover:underline");
  });

  it("frames the text in a chip inside a full-size button (decision X1)", () => {
    const onClick = vi.fn();
    render(
      <TextAction variant="chip" tone="muted" onClick={onClick}>
        Add places
      </TextAction>,
    );
    const button = screen.getByRole("button", { name: "Add places" });
    expect(button.className).toContain("min-h-touch");
    expect(button.className).not.toContain("hover:underline");
    const frame = button.querySelector('[data-slot="text-action-frame"]');
    expect(frame?.textContent).toBe("Add places");
    expect(frame?.className).toContain("border-control");
    fireEvent.click(frame!);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
