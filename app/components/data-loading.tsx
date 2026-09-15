export function DataLoading({ label = "Loading" }: { label?: string }) {
  return (
    <s-stack direction="block" gap="base" alignItems="center">
      <s-spinner accessibilityLabel={label}></s-spinner>
    </s-stack>
  );
}
