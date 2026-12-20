import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../store/theme'
import { motionTokens } from './motion'

export function Button({ variant = 'primary', children, ...props }: Omit<HTMLMotionProps<'button'>, 'children' | 'variant'> & {
  variant?: 'primary' | 'secondary' | 'quiet'
  children: ReactNode
}) {
  const reduced = useReducedMotion()
  return <motion.button type="button" {...props} className={`button button-${variant} ${props.className ?? ''}`}
    whileTap={reduced || props.disabled ? undefined : { scale: 0.97 }}
    whileHover={reduced || props.disabled ? undefined : { y: -1 }}
    transition={{ duration: motionTokens.quick }}>
    {children}
  </motion.button>
}

export function Input({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId()
  return <label className="field" htmlFor={id}><span>{label}</span><input {...props} id={id} /></label>
}
export function Card({ children }: { children: ReactNode }) {
  return <div className="surface-card">{children}</div>
}
export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>
}
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return <span className="tooltip"><span tabIndex={0} aria-describedby={id}>{children}</span>
    <span id={id} role="tooltip" className="tooltip-label">{label}</span></span>
}
export function ThemeToggle() {
  const { theme, toggle } = useTheme()
  return <Button variant="secondary" onClick={toggle} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}>
    {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />} <span>{theme === 'light' ? 'Dark' : 'Light'} mode</span>
  </Button>
}
