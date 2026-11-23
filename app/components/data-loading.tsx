import { SkeletonLines } from "./skeleton";

export function DataLoading({ label = "Loading" }: { label?: string }) {
  return <SkeletonLines label={label} />;
}