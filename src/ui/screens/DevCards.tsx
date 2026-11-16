import { CARD_COLORS, CARD_TYPES, type CardColor } from '../../core/cards';
import { CardView } from '../components/CardView';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { COLOR_NAMES, UI } from '../i18n/strings.zh';

const TYPE_COLORS: Record<string, CardColor> = {
  crab: 'deepBlue',
  boat: 'lightBlue',
  fish: 'yellow',
  shark: 'gray',
  swimmer: 'green',
  shell: 'lightOrange',
  octopus: 'purple',
  penguin: 'black',
  sailor: 'pink',
  mermaid: 'white',
  lighthouse: 'orange',
  shoal: 'deepBlue',
  colony: 'lightBlue',
  captain: 'black',
};

export function DevCards() {
  return (
    <div className="dev-cards">
      <header className="dev-cards__head">
        <div>
          <h1 className="dev-cards__title">{UI.devCardsTitle}</h1>
          <p className="dev-cards__sub">{UI.devCardsSub}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <a className="btn btn--ghost" href="#/">
            {UI.backHome}
          </a>
          <ThemeSwitch />
        </div>
      </header>

      <section className="dev-section">
        <h2>{UI.sectionTypes}</h2>
        <div className="dev-grid">
          {CARD_TYPES.map((type) => (
            <CardView key={type} type={type} color={TYPE_COLORS[type] ?? 'deepBlue'} size="lg" />
          ))}
        </div>
      </section>

      <section className="dev-section">
        <h2>{UI.sectionColors}</h2>
        <div className="dev-colors">
          {CARD_COLORS.map((color) => (
            <div className="dev-color" key={color}>
              <CardView type="fish" color={color} size="hand" compact num="" />
              <div className="dev-color__cap">
                <b>{COLOR_NAMES[color]}</b>
                {color}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="dev-section">
        <h2>{UI.sectionSizes}</h2>
        <div className="dev-sizes">
          <div className="dev-size">
            <CardView type="shell" color="lightOrange" size="lg" num="04/06" />
            <div className="dev-size__cap">{UI.sizeLg}</div>
          </div>
          <div className="dev-size">
            <CardView type="shell" color="lightOrange" size="hand" compact num="04/06" />
            <div className="dev-size__cap">{UI.sizeHand}</div>
          </div>
          <div className="dev-size">
            <CardView type="shell" color="lightOrange" size="mini" compact num="04" />
            <div className="dev-size__cap">{UI.sizeMini}</div>
          </div>
          <div className="dev-size">
            <CardView type="shell" color="lightOrange" size="lg" back />
            <div className="dev-size__cap">{UI.sizeBack}</div>
          </div>
        </div>
      </section>
    </div>
  );
}
