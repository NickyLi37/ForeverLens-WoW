/**
 * What a button of a pager needs. At the end of the row it only looks switched off: `disabled`
 * would take the keyboard focus away from whoever has stepped there.
 */
export const stepTo = (go: (() => void) | false | undefined) => ({
  'aria-disabled': !go,
  onClick: () => {
    if (go) go()
  },
})
