import { create } from 'zustand'

interface Filters {
  status?: string
  department?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

interface ReminderModalState {
  isOpen: boolean
  requestId?: string
  nodeId?: string
}

interface AppState {
  filters: Filters
  setFilters: (filters: Filters) => void
  selectedRequestId: string | null
  setSelectedRequest: (id: string | null) => void
  reminderModal: ReminderModalState
  openReminderModal: (requestId: string, nodeId: string) => void
  closeReminderModal: () => void
  connectionStatus: 'connected' | 'disconnected' | 'reconnecting'
  setConnectionStatus: (status: 'connected' | 'disconnected' | 'reconnecting') => void
}

export const useAppStore = create<AppState>((set) => ({
  filters: {},
  setFilters: (filters) => set({ filters }),
  selectedRequestId: null,
  setSelectedRequest: (id) => set({ selectedRequestId: id }),
  reminderModal: {
    isOpen: false,
  },
  openReminderModal: (requestId, nodeId) =>
    set({ reminderModal: { isOpen: true, requestId, nodeId } }),
  closeReminderModal: () =>
    set({ reminderModal: { isOpen: false } }),
  connectionStatus: 'disconnected',
  setConnectionStatus: (status) => set({ connectionStatus: status }),
}))