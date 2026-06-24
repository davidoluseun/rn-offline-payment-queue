const nairaformatter = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatAmount = (amount: string | number) => {
  const value = Number(amount);
  if (!Number.isFinite(value)) throw new Error("Amount must be a valid number");

  if (value < 0) throw new Error("Amount cannot be negative");
  return nairaformatter.format(Number(value));
};
