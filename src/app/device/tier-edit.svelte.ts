// A device's page whose text is being changed (decision 221): opened from the page's actions, shut with it.
class TierEdit {
  /** The device whose page now shown is edited, by its page's name. */
  at = $state<string | null>(null);
}
export const tierEdit = new TierEdit();
