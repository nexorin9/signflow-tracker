import React from 'react'
import { useAppStore } from '../store/useAppStore'

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待处理' },
  { value: 'in_progress', label: '进行中' },
  { value: 'completed', label: '已完成' },
  { value: 'cancelled', label: '已取消' },
]

const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: '按创建时间倒序' },
  { value: 'createdAt_asc', label: '按创建时间正序' },
  { value: 'updatedAt_desc', label: '按更新时间倒序' },
  { value: 'updatedAt_asc', label: '按更新时间正序' },
]

const DEPARTMENT_OPTIONS = [
  { value: '', label: '全部部门' },
  { value: '医务科', label: '医务科' },
  { value: '医保办', label: '医保办' },
  { value: '财务处', label: '财务处' },
  { value: '质控科', label: '质控科' },
  { value: '药剂科', label: '药剂科' },
  { value: '检验科', label: '检验科' },
  { value: '放射科', label: '放射科' },
  { value: '手术室', label: '手术室' },
  { value: 'ICU', label: 'ICU' },
  { value: '护理部', label: '护理部' },
]

interface FilterBarProps {
  onRefresh: () => void
  isRefreshing: boolean
}

export function FilterBar({ onRefresh, isRefreshing }: FilterBarProps) {
  const { filters, setFilters } = useAppStore()

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilters({ ...filters, status: e.target.value })
  }

  const handleDepartmentChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFilters({ ...filters, department: e.target.value })
  }

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const [sortBy, sortOrder] = e.target.value.split('_')
    setFilters({ ...filters, sortBy, sortOrder: sortOrder as 'asc' | 'desc' })
  }

  const getCurrentSortValue = () => {
    if (filters.sortBy && filters.sortOrder) {
      return `${filters.sortBy}_${filters.sortOrder}`
    }
    return 'createdAt_desc'
  }

  return (
    <div style={styles.container}>
      <div style={styles.filters}>
        <div style={styles.filterGroup}>
          <label style={styles.label}>状态</label>
          <select
            value={filters.status || ''}
            onChange={handleStatusChange}
            style={styles.select}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div style={styles.filterGroup}>
          <label style={styles.label}>部门</label>
          <select
            value={filters.department || ''}
            onChange={handleDepartmentChange}
            style={styles.select}
          >
            {DEPARTMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div style={styles.filterGroup}>
          <label style={styles.label}>排序</label>
          <select
            value={getCurrentSortValue()}
            onChange={handleSortChange}
            style={styles.select}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        onClick={onRefresh}
        disabled={isRefreshing}
        style={{
          ...styles.refreshButton,
          ...(isRefreshing ? styles.refreshButtonDisabled : {}),
        }}
      >
        {isRefreshing ? '刷新中...' : '🔄 刷新'}
      </button>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    backgroundColor: '#fff',
    borderBottom: '1px solid #e0e0e0',
    gap: '16px',
    flexWrap: 'wrap',
  },
  filters: {
    display: 'flex',
    gap: '16px',
    flexWrap: 'wrap',
  },
  filterGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  label: {
    fontSize: '13px',
    color: '#666',
    fontWeight: 500,
  },
  select: {
    padding: '8px 12px',
    borderRadius: '6px',
    border: '1px solid #ddd',
    fontSize: '13px',
    backgroundColor: '#fff',
    cursor: 'pointer',
    minWidth: '120px',
  },
  refreshButton: {
    padding: '8px 16px',
    borderRadius: '6px',
    border: 'none',
    backgroundColor: '#4fc3f7',
    color: '#fff',
    fontSize: '13px',
    fontWeight: 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
  },
  refreshButtonDisabled: {
    backgroundColor: '#b0bec5',
    cursor: 'not-allowed',
  },
}

export default FilterBar