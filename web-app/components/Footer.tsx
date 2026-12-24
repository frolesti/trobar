import { useState } from 'react'
import Link from 'next/link'
import contactEmails from '../../app/src/data/contactEmails.json'
import Wordmark from './Wordmark'

function ContactIcon({ kind }: { kind: 'email' | 'instagram' | 'form' }) {
  return (
    <svg className="footer-contact-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {kind === 'email' && <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>}
      {kind === 'instagram' && <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".5" fill="currentColor" /></>}
      {kind === 'form' && <><path d="M5 3h10l4 4v14H5z" /><path d="M15 3v5h4M8 12h8M8 16h8" /></>}
    </svg>
  )
}

export default function Footer() {
  const [openSection, setOpenSection] = useState<string | null>(null)

  const toggleSection = (key: string) => setOpenSection(prev => prev === key ? null : key)

  return (
    <footer className="site-footer" style={{
      borderTop: '1px solid var(--hairline)',
      padding: '36px 32px 24px',
      background: 'var(--brand-grana)',
    }}>
      <div className="footer-top" style={{
        maxWidth: 1160,
        margin: '0 auto',
        display: 'grid',
        gridTemplateColumns: '1.5fr 1fr 1fr 1fr',
        gap: 40,
        marginBottom: 24,
      }}>
        {/* Marca */}
        <div className="footer-brand">
          <div className="footer-brand-lockup">
            <img className="site-footer-head" src="/assets/logos/mascot-head-cream.svg" width={48} height={48} alt="" aria-hidden="true" />
            <Wordmark width={120} variant="cream" circular decorative />
          </div>
          <p className="footer-brand-description" style={{ fontSize: 16, lineHeight: 1.8, maxWidth: 260, margin: 0 }}>
            El mapa col·laboratiu per trobar on veure el Barça, fet pels culers i per als culers.
          </p>
        </div>

        {/* Producte */}
        <div className="footer-desktop">
          <h2 className="footer-heading">
            Producte
          </h2>
          <ul className="footer-list">
            <li><Link href="/#com-funciona" style={{ fontSize: 16, color: 'var(--cream-70)' }}>Com funciona</Link></li>
            <li><Link href="/per-a-bars" style={{ fontSize: 16, color: 'var(--cream-70)' }}>Per a bars</Link></li>
            <li><Link href="/per-a-bars#preus" style={{ fontSize: 16, color: 'var(--cream-70)' }}>Preus</Link></li>
          </ul>
        </div>

        {/* Contacte */}
        <div className="footer-desktop">
          <h2 className="footer-heading">
            Contacte
          </h2>
          <ul className="footer-list">
            <li><a className="footer-contact-link" href={`mailto:${contactEmails.general}`}><ContactIcon kind="email" />{contactEmails.general}</a></li>
            <li><a className="footer-contact-link" href="https://www.instagram.com/trobarapp/" target="_blank" rel="noopener noreferrer"><ContactIcon kind="instagram" />Instagram</a></li>
            <li><Link className="footer-contact-link" href="/contacte"><ContactIcon kind="form" />Formulari</Link></li>
          </ul>
        </div>

        {/* Legal */}
        <div className="footer-desktop">
          <h2 className="footer-heading">
            Legal
          </h2>
          <ul className="footer-list">
            <li><Link href="/termes-condicions" style={{ fontSize: 16, color: 'var(--cream-70)' }}>Termes del servei</Link></li>
            <li><Link href="/politica-privacitat" style={{ fontSize: 16, color: 'var(--cream-70)' }}>Política de privacitat</Link></li>
          </ul>
        </div>
      </div>

      <div className="footer-mobile" style={{ maxWidth: 1160, margin: '0 auto 16px' }}>
        <div className="footer-mobile-row">
          <button
            type="button"
            className="footer-mobile-title"
            aria-expanded={openSection === 'producte'}
            aria-controls="footer-producte-links"
            onClick={() => toggleSection('producte')}
          >
            Producte
            <span>{openSection === 'producte' ? 'Amaga' : 'Mostra'}</span>
          </button>
            <ul id="footer-producte-links" className="footer-mobile-list" hidden={openSection !== 'producte'}>
              <li><Link href="/#com-funciona">Com funciona</Link></li>
              <li><Link href="/per-a-bars">Per a bars</Link></li>
              <li><Link href="/per-a-bars#preus">Preus</Link></li>
            </ul>
        </div>

        <div className="footer-mobile-row">
          <button
            type="button"
            className="footer-mobile-title"
            aria-expanded={openSection === 'contacte'}
            aria-controls="footer-contacte-links"
            onClick={() => toggleSection('contacte')}
          >
            Contacte
            <span>{openSection === 'contacte' ? 'Amaga' : 'Mostra'}</span>
          </button>
            <ul id="footer-contacte-links" className="footer-mobile-list" hidden={openSection !== 'contacte'}>
              <li><a className="footer-contact-link" href={`mailto:${contactEmails.general}`}><ContactIcon kind="email" />{contactEmails.general}</a></li>
              <li><a className="footer-contact-link" href="https://www.instagram.com/trobarapp/" target="_blank" rel="noopener noreferrer"><ContactIcon kind="instagram" />Instagram</a></li>
              <li><Link className="footer-contact-link" href="/contacte"><ContactIcon kind="form" />Formulari</Link></li>
            </ul>
        </div>

        <div className="footer-mobile-row">
          <button
            type="button"
            className="footer-mobile-title"
            aria-expanded={openSection === 'legal'}
            aria-controls="footer-legal-links"
            onClick={() => toggleSection('legal')}
          >
            Legal
            <span>{openSection === 'legal' ? 'Amaga' : 'Mostra'}</span>
          </button>
            <ul id="footer-legal-links" className="footer-mobile-list" hidden={openSection !== 'legal'}>
              <li><Link href="/termes-condicions">Termes del servei</Link></li>
              <li><Link href="/politica-privacitat">Política de privacitat</Link></li>
            </ul>
        </div>
      </div>

      <div className="footer-bottom" style={{ borderTop: '1px solid var(--hairline)', paddingTop: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <span style={{ fontSize: 16, color: 'var(--cream-40)' }}>
          © {new Date().getFullYear()} troBar · Producte de{' '}
          <a href="https://frolesti.cat" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--gold)', fontWeight: 600 }}>
            frolesti
          </a>
          {' '}· Tots els drets reservats
        </span>
      </div>

      <style jsx>{`
        :global(.footer-heading) {
          margin: 0 0 16px;
          color: var(--gold);
          font-family: var(--font-body);
          font-size: 16px;
          font-weight: 600;
          line-height: 1.5;
        }
        :global(.footer-list) {
          display: flex;
          flex-direction: column;
          gap: 12px;
          list-style: none;
          margin: 0;
          padding: 0 0 0 16px;
        }
        :global(.site-footer a) {
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        :global(.footer-contact-link) {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: var(--cream-70);
          font-size: 16px;
          overflow-wrap: anywhere;
        }
        :global(.footer-contact-icon) {
          flex: none;
          width: 20px;
          height: 20px;
        }
        :global(.footer-mobile) {
          display: none;
        }
        :global(.footer-mobile-row) {
          border-top: 1px solid var(--hairline);
          padding: 6px 0;
        }
        :global(.footer-mobile-title) {
          display: flex;
          align-items: center;
          justify-content: space-between;
          min-height: 44px;
          width: 100%;
          background: transparent;
          border: none;
          text-align: left;
          padding: 4px 0;
          font-family: var(--font-body);
          font-size: 16px;
          font-weight: 600;
          letter-spacing: 0;
          color: var(--gold);
          cursor: pointer;
        }
        :global(.footer-mobile-list) {
          list-style: none;
          margin: 10px 0 4px;
          padding: 0 0 0 16px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        :global(.footer-mobile-list[hidden]) {
          display: none;
        }
        :global(.footer-mobile-list li a) {
          display: inline-flex;
          align-items: center;
          min-height: 44px;
          color: var(--cream-70);
          font-size: 16px;
        }
        @media (max-width: 900px) {
          :global(.footer-top) {
            gap: 28px !important;
            margin-bottom: 32px !important;
          }
        }
        @media (max-width: 768px) {
          footer {
            padding: 28px 20px 20px !important;
          }
          :global(.footer-top) {
            display: block !important;
            margin-bottom: 16px !important;
          }
          :global(.footer-desktop) {
            display: none !important;
          }
          :global(.footer-brand-description) {
            display: none;
          }
          :global(.footer-mobile) {
            display: block;
          }
          :global(.footer-bottom) {
            padding-top: 16px !important;
          }
        }
        @media (max-width: 480px) {
          footer {
            padding: 24px 18px 20px !important;
          }
          :global(.footer-bottom) {
            flex-direction: row !important;
            align-items: flex-start !important;
          }
        }
      `}</style>
    </footer>
  )
}
