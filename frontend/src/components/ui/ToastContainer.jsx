import React from 'react'
import styles from './ToastContainer.module.css'

const ICONS = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' }

export default function ToastContainer({ toasts }) {
  return (
    <div className={styles.container}>
      {toasts.map(t => (
        <div key={t.id} className={`${styles.toast} ${styles[t.type]} fade-up`}>
          <span className={styles.icon}>{ICONS[t.type] || 'ℹ️'}</span>
          <span className={styles.msg}>{t.msg}</span>
        </div>
      ))}
    </div>
  )
}
