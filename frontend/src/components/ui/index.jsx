// components/ui/Card.jsx
import React from 'react'
import styles from './UI.module.css'

export function Card({ children, className = '', variant = '', ...props }) {
  const varClass = variant ? styles[`card_${variant}`] : ''
  return (
    <div className={`${styles.card} ${varClass} ${className}`} {...props}>
      {children}
    </div>
  )
}

export function SectionHeader({ icon, title, sub, gradient = '' }) {
  return (
    <div className={styles.sectionHeader}>
      <div className={styles.sectionIconWrap} style={gradient ? { background: gradient } : {}}>
        <span className={styles.sectionIcon}>{icon}</span>
      </div>
      <div>
        <div className={styles.sectionTitle}>{title}</div>
        {sub && <div className={styles.sectionSub}>{sub}</div>}
      </div>
    </div>
  )
}

export function StatChip({ value, label, color = 'volt', gradient = '' }) {
  return (
    <div className={`${styles.statChip} ${styles[`chip_${color}`]}`}>
      <div className={styles.statValue} style={gradient ? { background: gradient, WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent', backgroundClip:'text' } : {}}>
        {value}
      </div>
      <div className={styles.statLabel}>{label}</div>
    </div>
  )
}

export function Badge({ children, color = 'volt' }) {
  return <span className={`${styles.badge} ${styles[`badge_${color}`]}`}>{children}</span>
}

export function Spinner({ size = 24 }) {
  return (
    <div className={styles.spinner} style={{ width: size, height: size, borderWidth: Math.max(2, size / 10) }} />
  )
}

export function EmptyState({ icon, title, sub }) {
  return (
    <div className={styles.empty}>
      <div className={styles.emptyIcon}>{icon}</div>
      <div className={styles.emptyTitle}>{title}</div>
      {sub && <div className={styles.emptySub}>{sub}</div>}
    </div>
  )
}

export function Button({ children, variant = 'primary', size = 'md', onClick, disabled, className = '', ...props }) {
  return (
    <button
      className={`${styles.btn} ${styles[`btn_${variant}`]} ${styles[`btn_${size}`]} ${className}`}
      onClick={onClick}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  )
}

export function Input({ label, ...props }) {
  return (
    <div className={styles.inputWrap}>
      {label && <label className={styles.inputLabel}>{label}</label>}
      <input className={styles.input} {...props} />
    </div>
  )
}

export function Select({ label, children, ...props }) {
  return (
    <div className={styles.inputWrap}>
      {label && <label className={styles.inputLabel}>{label}</label>}
      <select className={styles.input} {...props}>{children}</select>
    </div>
  )
}

export function PageGrid({ children }) {
  return <div className={styles.pageGrid}>{children}</div>
}

export function PageCol({ children, span = 1 }) {
  return <div className={`${styles.pageCol} ${styles[`col${span}`]}`}>{children}</div>
}
