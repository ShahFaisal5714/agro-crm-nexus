export const EXPENSE_CATEGORY_OPTIONS = [
  "Travel",
  "Meals",
  "Accommodation",
  "Fuel",
  "Food & Entertainment",
  "Office Supplies",
  "Marketing",
  "Utilities",
  "Rent",
  "Salaries",
  "Maintenance",
  "Other",
] as const;

export const getExpenseCategoryFormValues = (savedCategory: string) => {
  const isStandardCategory =
    savedCategory !== "Other" &&
    EXPENSE_CATEGORY_OPTIONS.some((option) => option === savedCategory);

  return {
    selection: isStandardCategory ? savedCategory : "Other",
    customName: isStandardCategory || savedCategory === "Other" ? "" : savedCategory,
  };
};

export const resolveExpenseCategory = (
  selection: string,
  customName: string,
): string | null => {
  if (selection !== "Other") return selection.trim() || null;
  return customName.trim() || null;
};

export const summarizeExpensesByCategory = (
  expenses: Array<{ category: string; amount: number }>,
) => {
  const totals = new Map<string, { category: string; amount: number; count: number }>();

  for (const expense of expenses) {
    const category = expense.category?.trim() || "Uncategorized";
    const current = totals.get(category) ?? { category, amount: 0, count: 0 };
    current.amount += Number(expense.amount) || 0;
    current.count += 1;
    totals.set(category, current);
  }

  return Array.from(totals.values()).sort(
    (a, b) => b.amount - a.amount || a.category.localeCompare(b.category),
  );
};