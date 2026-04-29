import React from 'react'
import { Link, useLocation } from 'react-router-dom'

interface NavItem {
  path: string
  label: string
  icon: string
}

const navItems: NavItem[] = [
  { path: '/dashboard', label: '看板首页', icon: '📊' },
  { path: '/stats', label: '数据统计', icon: '📈' },
]

interface SidebarProps {
  overdueCount?: number
}

export function Sidebar({ overdueCount = 0 }: SidebarProps) {
  const location = useLocation()

  return (
    <aside style={styles.sidebar}>
      <div style={styles.logo}>
        <h2 style={styles.logoText}>会签催办</h2>
        <p style={styles.logoSubtext}>透视墙</p>
      </div>

      <nav style={styles.nav}>
        {navItems.map((item) => {
          const isActive = location.pathname === item.path
          const showBadge = item.path === '/dashboard' && overdueCount > 0

          return (
            <Link
              key={item.path}
              to={item.path}
              style={{
                ...styles.navItem,
                ...(isActive ? styles.navItemActive : {}),
              }}
            >
              <span style={styles.navIcon}>{item.icon}</span>
              <span style={styles.navLabel}>{item.label}</span>
              {showBadge && (
                <span style={styles.badge}>{overdueCount}</span>
              )}
            </Link>
          )
        })}
      </nav>

      <div style={styles.footer}>
        <p style={styles.footerText}>多部门会签进度追踪</p>
      </div>
    </aside>
  )
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: '220px',
    minHeight: '100vh',
    backgroundColor: '#1a1a2e',
    color: '#fff',
    display: 'flex',
    flexDirection: 'column',
    padding: '20px 0',
  },
  logo: {
    padding: '0 20px 20px',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
    marginBottom: '20px',
  },
  logoText: {
    margin: 0,
    fontSize: '18px',
    fontWeight: 'bold',
    color: '#4fc3f7',
  },
  logoSubtext: {
    margin: '4px 0 0',
    fontSize: '12px',
    color: 'rgba(255,255,255,0.5)',
  },
  nav: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    padding: '0 10px',
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 16px',
    borderRadius: '8px',
    color: 'rgba(255,255,255,0.7)',
    textDecoration: 'none',
    transition: 'all 0.2s',
    fontSize: '14px',
  },
  navItemActive: {
    backgroundColor: 'rgba(79, 195, 247, 0.15)',
    color: '#4fc3f7',
  },
  navIcon: {
    fontSize: '16px',
  },
  navLabel: {
    flex: 1,
  },
  badge: {
    backgroundColor: '#f44336',
    color: '#fff',
    fontSize: '11px',
    fontWeight: 'bold',
    padding: '2px 6px',
    borderRadius: '10px',
    minWidth: '18px',
    textAlign: 'center',
  },
  footer: {
    padding: '20px',
    borderTop: '1px solid rgba(255,255,255,0.1)',
    marginTop: 'auto',
  },
  footerText: {
    margin: 0,
    fontSize: '11px',
    color: 'rgba(255,255,255,0.3)',
    textAlign: 'center',
  },
}

export default Sidebar