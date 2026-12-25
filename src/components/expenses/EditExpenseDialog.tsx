import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Expense } from "@/hooks/useExpenses";
import {
  EXPENSE_CATEGORY_OPTIONS,
  getExpenseCategoryFormValues,
  resolveExpenseCategory,
} from "@/lib/expenseCategories";

interface EditExpenseDialogProps {
  expense: Expense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const EditExpenseDialog = ({ expense, open, onOpenChange }: EditExpenseDialogProps) => {
  const [loading, setLoading] = useState(false);
  const [initialCategory] = useState(() => getExpenseCategoryFormValues(expense.category));
  const [category, setCategory] = useState(initialCategory.selection);
  const [customCategory, setCustomCategory] = useState(initialCategory.customName);
  const queryClient = useQueryClient();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const resolvedCategory = resolveExpenseCategory(category, customCategory);
    if (!resolvedCategory) return;
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    const expenseData = {
      category: resolvedCategory,
      amount: parseFloat(formData.get("amount") as string),
      expense_date: formData.get("expense_date") as string,
      description: formData.get("description") as string || null,
    };

    const { error } = await supabase
      .from("expenses")
      .update(expenseData)
      .eq("id", expense.id);

    if (error) {
      console.error("Failed to update expense:", error);
      toast.error("Failed to update expense. Please try again.");
    } else {
      toast.success("Expense updated successfully");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      onOpenChange(false);
    }

    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Expense</DialogTitle>
          <DialogDescription>Update expense details</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Category *</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {category === "Other" && (
            <div className="space-y-2">
              <Label htmlFor="edit-custom-expense-category">Category name *</Label>
              <Input
                id="edit-custom-expense-category"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Enter expense category"
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="amount">Amount *</Label>
            <Input
              id="amount"
              name="amount"
              type="number"
              step="0.01"
              min="0"
              defaultValue={expense.amount}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="expense_date">Date *</Label>
            <Input
              id="expense_date"
              name="expense_date"
              type="date"
              defaultValue={expense.expense_date}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              defaultValue={expense.description || ""}
              rows={3}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Updating..." : "Update Expense"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
