import { Routes, Route, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import SignRequestDetail from './pages/SignRequestDetail'
import Stats from './pages/Stats'
import { ReminderModal } from './components/ReminderModal'

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/signrequest/:id" element={<SignRequestDetail />} />
        <Route path="/stats" element={<Stats />} />
      </Routes>
      <ReminderModal />
    </>
  )
}

export default App