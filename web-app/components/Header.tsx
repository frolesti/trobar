import Link from 'next/link'
import { useState, useEffect } from 'react'
import Wordmark from './Wordmark'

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
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        document.querySelector<HTMLButtonElement>('.site-header-burger')?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  useEffect(() => {
    const headerBrand = document.querySelector<HTMLElement>('.site-header-brand')
    const headerHead = document.querySelector<HTMLImageElement>('.site-header-head')
    const headerWordmark = headerBrand?.querySelector<HTMLImageElement>('img:not(.site-header-head)')
    const footerBrand = document.querySelector<HTMLElement>('.footer-brand-lockup')
    if (!headerBrand || !headerHead || !headerWordmark || !footerBrand) return

    const traveller = document.createElement('div')
    traveller.className = 'mascot-flight'
    traveller.setAttribute('aria-hidden', 'true')
    const travellingHead = document.createElement('span')
    travellingHead.className = 'mascot-flight-head'
    const travellingWordmark = document.createElement('span')
    travellingWordmark.className = 'mascot-flight-wordmark'
    traveller.append(travellingHead, travellingWordmark)
    document.body.appendChild(traveller)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0

    const isLightSurface = (x: number, y: number) => {
      let surface: Element | null = document.elementFromPoint(x, y)?.closest('header, main, section, footer') ?? document.body
      while (surface) {
        const color = window.getComputedStyle(surface).backgroundColor
        const match = color.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/)
        if (match && (match[4] === undefined || Number(match[4]) >= 0.5)) {
          return (Number(match[1]) * 0.2126 + Number(match[2]) * 0.7152 + Number(match[3]) * 0.0722) > 127.5
        }
        surface = surface.parentElement
      }
      return false
    }

    const update = () => {
      frame = 0
      const source = headerBrand.getBoundingClientRect()
      const head = headerHead.getBoundingClientRect()
      const wordmark = headerWordmark.getBoundingClientRect()
      const destination = footerBrand.getBoundingClientRect()
      const progress = Math.max(0, Math.min(1, (window.innerHeight - destination.top) / Math.min(240, window.innerHeight * 0.4)))
      const moving = progress > 0 && progress < 1 && !motion.matches
      headerBrand.dataset.footerVisible = String(progress > 0 && !motion.matches)
      footerBrand.dataset.inTransit = String(moving)
      traveller.hidden = !moving
      if (moving) {
        const eased = progress * progress * (3 - 2 * progress)
        const x = source.left + (destination.left - source.left) * eased
        const y = source.top + (destination.top - source.top) * eased - Math.sin(Math.PI * eased) * 20
        const scale = 1 + (destination.width / source.width - 1) * eased
        travellingHead.style.width = `${head.width}px`
        travellingHead.style.height = `${head.height}px`
        travellingWordmark.style.width = `${wordmark.width}px`
        travellingWordmark.style.height = `${wordmark.height}px`
        travellingWordmark.style.marginTop = `${wordmark.top - head.bottom}px`
        traveller.style.width = `${source.width}px`
        traveller.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`
        traveller.dataset.lightSurface = String(isLightSurface(x + source.width * scale / 2, y + source.height * scale / 2))
      }
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    motion.addEventListener('change', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      motion.removeEventListener('change', schedule)
      if (frame) cancelAnimationFrame(frame)
      traveller.remove()
      delete headerBrand.dataset.footerVisible
      delete footerBrand.dataset.inTransit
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
        <img className="site-header-head" src="/assets/logos/mascot-head-cream.svg" width={36} height={36} alt="" aria-hidden="true" />
        <Wordmark width={104} variant="cream" circular decorative />
      </Link>

      <button
        type="button"
        className="site-header-burger"
        aria-label={menuOpen ? 'Tanca el menú' : 'Obre el menú'}
        aria-expanded={menuOpen}
        aria-controls="site-navigation"
        onClick={() => setMenuOpen(v => !v)}
      >
        <span />
        <span />
        <span />
      </button>

      <nav id="site-navigation" aria-label="Navegació principal" className={`site-header-nav ${menuOpen ? 'open' : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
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
