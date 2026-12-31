import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'Eight&Eight — Modern Construction & Engineering';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

async function loadHeroDataUri(): Promise<string | null> {
  try {
    const filePath = join(process.cwd(), 'public', 'images', 'hero-construction.jpg');
    const buf = await readFile(filePath);
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function Image() {
  const heroSrc = await loadHeroDataUri();

  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#091525',
          backgroundImage:
            'linear-gradient(135deg, #091525 0%, #102542 55%, #163052 100%)',
          color: '#FFFFFF',
          fontFamily: 'sans-serif',
        }}
      >
        {heroSrc ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={heroSrc}
            alt=""
            width={1200}
            height={630}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '1200px',
              height: '630px',
              objectFit: 'cover',
            }}
          />
        ) : null}

        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage:
              'linear-gradient(115deg, rgba(7,17,31,0.92) 0%, rgba(7,17,31,0.72) 55%, rgba(7,17,31,0.52) 100%)',
          }}
        />

        {/* Top Brand Row */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: '#C59B27',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#0E1318',
              fontSize: '20px',
              fontWeight: 800,
            }}
          >
            8&amp;8
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '26px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              Eight&amp;Eight
            </span>
            <span
              style={{
                fontSize: '13px',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: '#EBD078',
              }}
            >
              Construction &amp; Engineering
            </span>
          </div>
        </div>

        {/* Main Headline */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', maxWidth: '820px' }}>
          <div style={{ fontSize: '68px', fontWeight: 800, lineHeight: 1.05, letterSpacing: '-0.03em' }}>
            Modern builds,
          </div>
          <div
            style={{
              fontSize: '68px',
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
              color: '#C59B27',
            }}
          >
            verified on site.
          </div>
          <div style={{ fontSize: '24px', color: '#E2E8F0', marginTop: '20px', lineHeight: 1.35 }}>
            Homes, commercial spaces, civil engineering &amp; turnkey finishing.
          </div>
        </div>

        {/* Footer Strip */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.2)',
            paddingTop: '22px',
            fontSize: '18px',
            color: '#CBD5E1',
          }}
        >
          <span>Clean design. Disciplined delivery.</span>
          <span style={{ color: '#EBD078', fontWeight: 600 }}>Request Quote &bull; Book Video Call</span>
        </div>
      </div>
    ),
    { ...size }
  );
}