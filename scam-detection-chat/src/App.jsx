import React, { useState } from 'react'
import ChatBox from './components/ChatBox'
import Header from './components/Header'

function App() {
  const [activeView, setActiveView] = useState('chat')

  return (
    <div className="flex flex-col h-screen overflow-hidden dark:bg-gray-900 transition-colors duration-300">
      <Header activeView={activeView} onChangeView={setActiveView} />
      <main className="flex-1 overflow-hidden relative">
        <ChatBox activeView={activeView} />
      </main>
    </div>
  )
}

export default App
