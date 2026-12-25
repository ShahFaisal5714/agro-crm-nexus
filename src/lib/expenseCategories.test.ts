import { describe, expect, it } from "vitest";
import {
  getExpenseCategoryFormValues,
  resolveExpenseCategory,
  summarizeExpensesByCategory,
} from "./expenseCategories";

describe("expense categories", () => {
  it("saves the entered name when Other is selected and trims extra spaces", () => {
    expect(resolveExpenseCategory("Other", "  Vehicle repairs ")).toBe("Vehicle repairs");
  });

  it("requires a name for Other instead of saving a blank category", () => {
    expect(resolveExpenseCategory("Other", "   ")).toBeNull();
  });

  it("keeps existing custom category names editable", () => {
    expect(getExpenseCategoryFormValues("Vehicle repairs")).toEqual({
      selection: "Other",
      customName: "Vehicle repairs",
    });
  });

  it("summarizes all amounts by saved category from largest to smallest", () => {
    expect(summarizeExpensesByCategory([
      { category: "Travel", amount: 500 },
      { category: "Vehicle repairs", amount: 1200 },
      { category: "Travel", amount: 250 },
    ])).toEqual([
      { category: "Vehicle repairs", amount: 1200, count: 1 },
      { category: "Travel", amount: 750, count: 2 },
    ]);
  });
});