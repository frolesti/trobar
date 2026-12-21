import Link from 'next/link'
import { useState, useEffect } from 'react'

export default function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const headerHead = document.querySelector<HTMLElement>('.site-header-head')
    const footerHead = document.querySelector<HTMLElement>('.site-footer-head')
    const footer = document.querySelector<HTMLElement>('.site-footer')
    if (!headerHead || !footerHead || !footer || !('IntersectionObserver' in window)) return

    let animation: Animation | undefined
    let wasVisible = false
    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry.isIntersecting
      if (visible === wasVisible) return
      wasVisible = visible
      const source = headerHead.getBoundingClientRect()
      const destination = footerHead.getBoundingClientRect()
      animation?.cancel()
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        headerHead.dataset.footerVisible = String(visible)
        return
      }
      const start = { transform: `translate(${source.left - destination.left}px, ${source.top - destination.top}px) scale(${source.width / destination.width})` }
      const end = { transform: 'translate(0, 0) scale(1)' }
      headerHead.dataset.footerVisible = 'true'
      animation = footerHead.animate(visible ? [start, end] : [end, start], { duration: 450, easing: 'ease-out' })
      if (!visible) animation.onfinish = () => { headerHead.dataset.footerVisible = 'false' }
    }, { threshold: 0.1 })
    observer.observe(footer)
    return () => {
      observer.disconnect()
      animation?.cancel()
    }
  }, [])

  return (
    <header className="site-header" style={{
      position: 'fixed',
      top: 0, left: 0, right: 0,
      zIndex: 1000,
      overflow: 'visible',
      padding: '20px 48px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      background: 'var(--brand-grana)',
      borderBottom: scrolled ? '1px solid var(--cream-15)' : '1px solid transparent',
      transition: 'background .4s ease, border-color .4s ease',
    }}>
      <Link href="/" aria-label="troBar — inici" className="site-header-brand">
        <img className="site-header-head" src="/assets/logos/apple-touch-icon.png" width={52} height={52} alt="" aria-hidden="true" />
      </Link>

      <button
        type="button"
        className="site-header-burger"
        aria-label={menuOpen ? 'Tancar menú' : 'Obrir menú'}
        aria-expanded={menuOpen}
        aria-controls="site-navigation"
        onClick={() => setMenuOpen(v => !v)}
      >
        <span />
        <span />
        <span />
      </button>

      <nav id="site-navigation" className={`site-header-nav ${menuOpen ? 'open' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <Link href="/#qui-som" onClick={() => setMenuOpen(false)} style={{
          color: 'var(--cream-70)',
          fontFamily: 'var(--font-body)',
          fontSize: 16,
          fontWeight: 500,
          letterSpacing: 0,
        }}>
          Qui som
        </Link>
        <Link href="/#com-funciona" onClick={() => setMenuOpen(false)} style={{
          color: 'var(--cream-70)',
          fontFamily: 'var(--font-body)',
          fontSize: 16,
          fontWeight: 500,
          letterSpacing: 0,
        }}>
          Com funciona
        </Link>
        <Link href="/#descarrega" onClick={() => setMenuOpen(false)} style={{
          color: 'var(--cream-70)',
          fontFamily: 'var(--font-body)',
          fontSize: 16,
          fontWeight: 500,
          letterSpacing: 0,
        }}>
          Descarrega
        </Link>
        <Link href="/per-a-bars" onClick={() => setMenuOpen(false)} className="btn site-header-cta" style={{ padding: '10px 24px' }}>
          Ets un bar?
        </Link>
      </nav>
    </header>
  )
}
