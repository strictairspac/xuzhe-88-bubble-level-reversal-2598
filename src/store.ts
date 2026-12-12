import { defineStore } from 'pinia'
import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import { workspace } from './core/state'

export const useWorkspace = defineStore('workspace', () => {
  const state = shallowRef(workspace.state())
  workspace.subscribe(() => { state.value = workspace.state() })

  // Returning to the page (or restoring it after a closed projection tab) re-reads the shared
  // browser store before the review sheet renders.
  const sync = () => { workspace.sync() }
  onMounted(() => {
    sync()
    window.addEventListener('pageshow', sync)
    window.addEventListener('focus', sync)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('pageshow', sync)
    window.removeEventListener('focus', sync)
  })

  return { state }
})

export { workspace }
