const DOUBLE_CLICK_DELAY_MS = 350;

export function createIslandClickActions(
  onSingleClick: () => void,
  onDoubleClick: () => void,
) {
  let pendingClick: ReturnType<typeof setTimeout> | null = null;

  return {
    click() {
      if (pendingClick !== null) clearTimeout(pendingClick);
      pendingClick = setTimeout(() => {
        pendingClick = null;
        onSingleClick();
      }, DOUBLE_CLICK_DELAY_MS);
    },
    doubleClick() {
      if (pendingClick !== null) clearTimeout(pendingClick);
      pendingClick = null;
      onDoubleClick();
    },
    cancel() {
      if (pendingClick !== null) clearTimeout(pendingClick);
      pendingClick = null;
    },
  };
}