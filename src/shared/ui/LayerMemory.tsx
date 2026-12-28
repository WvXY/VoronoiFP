export type LayerMemoryProps = { remember: boolean; failed: boolean; toggle: () => void }

export function LayerMemory({ remember, toggle, failed }: LayerMemoryProps) {
  return (
    <>
      <hr />
      <label title="Keep these layers in this browser the next time you open this workspace">
        Remember layers
        <input type="checkbox" role="switch" checked={remember} onChange={toggle} />
      </label>
      {failed && <p role="status">Could not save layer preferences in this browser.</p>}
    </>
  )
}
