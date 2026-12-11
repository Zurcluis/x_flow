import { describe, expect, it, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { replaceUrlParams, useUrlState } from "@/lib/url-state";

describe("url-state", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/production");
  });

  it("reads default value and updates URL searchParams on change", () => {
    const { result } = renderHook(() =>
      useUrlState<"kanban" | "list">("view", "kanban", ["kanban", "list"])
    );
    expect(result.current[0]).toBe("kanban");

    act(() => {
      result.current[1]("list");
    });

    expect(result.current[0]).toBe("list");
    expect(window.location.search).toBe("?view=list");

    act(() => {
      result.current[1]("kanban");
    });

    expect(result.current[0]).toBe("kanban");
    expect(window.location.search).toBe("");
  });

  it("restores state from existing URL query string and ignores invalid allowed values", () => {
    window.history.replaceState(null, "", "/production?tab=waiting_parts&view=invalid");

    const { result: tabHook } = renderHook(() =>
      useUrlState<"all" | "in_progress" | "waiting_parts">(
        "tab",
        "all",
        ["all", "in_progress", "waiting_parts"]
      )
    );
    const { result: viewHook } = renderHook(() =>
      useUrlState<"kanban" | "list">("view", "kanban", ["kanban", "list"])
    );

    expect(tabHook.current[0]).toBe("waiting_parts");
    expect(viewHook.current[0]).toBe("kanban");
  });

  it("updates multiple params atomically via replaceUrlParams", () => {
    replaceUrlParams({ tab: "forecast", week: "2026-12-21", empty: null });
    expect(window.location.search).toBe("?tab=forecast&week=2026-12-21");
  });
});
