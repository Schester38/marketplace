import { Link } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import LogicielIcon from "../components/LogicielIcon.jsx";
import { useLang } from "../i18n.jsx";
import { LOGICIELS, LOGICIEL_ORDER } from "../data/logiciels.js";

const COMING_SOON = [
  {
    icon: "⚡",
    title: "Automatisation",
    desc: "Automatisez vos tâches répétitives et gagnez du temps.",
  },
  {
    icon: "🔒",
    title: "Sécurité & données",
    desc: "Protégez vos données et vos transactions en toute confiance.",
  },
];

export default function Logiciels() {
  const { t } = useLang();
  const apps = LOGICIEL_ORDER.map((slug) => LOGICIELS[slug]);

  return (
    <main className="boost-page">
      <Seo
        title={t("Logiciels — MboppiShop")}
        description={t(
          "Téléchargez gratuitement LIGUAD et Holy Voice, les applications Android de MboppiShop."
        )}
      />
      <div className="boost-shell">
        <section className="boost-hero boost-fade-up">
          <div className="boost-hero-grid tw-absolute tw-inset-0" aria-hidden="true" />
          <span className="boost-orb boost-orb-a" aria-hidden="true" />
          <span className="boost-orb boost-orb-b" aria-hidden="true" />
          <div className="boost-hero-inner">
            <div className="tw-min-w-0">
              <span className="boost-eyebrow">
                <span className="tw-h-3.5 tw-w-3.5 tw-flex-none">💻</span>
                {t("Logiciels")}
              </span>
              <h1 className="boost-title">{t("Des logiciels pour booster votre productivité.")}</h1>
              <p className="boost-lead">
                {t(
                  "Téléchargez nos applications Android gratuites : LIGUAD pour traduire les messages WhatsApp et Holy Voice, le recueil de 800 chants qui fonctionne hors connexion."
                )}
              </p>
              <div className="tw-mt-6 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                <Link to={LOGICIELS.liguad.path} className="boost-btn boost-btn-light">
                  {t("Découvrir LIGUAD")}
                </Link>
                <Link to={LOGICIELS["holy-voice"].path} className="boost-btn boost-btn-light">
                  {t("Découvrir Holy Voice")}
                </Link>
                <span className="tw-inline-flex tw-items-center tw-gap-2 tw-rounded-full tw-bg-white/15 tw-px-4 tw-py-3 tw-text-sm tw-font-bold tw-backdrop-blur">
                  {t("Téléchargements gratuits disponibles")}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="tw-mt-8 tw-grid tw-gap-4 sm:tw-grid-cols-2">
          {apps.map((app) => (
            <Link
              key={app.slug}
              to={app.path}
              className="boost-card boost-card-pad tw-block tw-no-underline tw-transition hover:-tw-translate-y-1"
            >
              <LogicielIcon app={app} />
              <h3 className="tw-mt-4 tw-text-lg tw-font-bold tw-text-[var(--boost-text)]">
                {t(app.title)}
              </h3>
              <p className="tw-mt-2 tw-text-sm tw-text-[var(--boost-muted)]">
                {t(app.description)}
              </p>
              <p className="tw-mt-3 tw-text-xs tw-font-semibold tw-text-[var(--boost-muted)]">
                {t(app.meta)}
              </p>
              <span className="boost-link tw-mt-4">{t("Voir la présentation")} →</span>
            </Link>
          ))}
          {COMING_SOON.map((feature) => (
            <div key={feature.title} className="boost-card boost-card-pad">
              <div className="tw-flex tw-h-14 tw-w-14 tw-items-center tw-justify-center tw-rounded-xl tw-bg-gradient-to-br tw-from-emerald-500 tw-to-teal-600 tw-text-2xl tw-shadow-lg">
                {feature.icon}
              </div>
              <h3 className="tw-mt-4 tw-text-lg tw-font-bold tw-text-[var(--boost-text)]">
                {t(feature.title)}
              </h3>
              <p className="tw-mt-2 tw-text-sm tw-text-[var(--boost-muted)]">{t(feature.desc)}</p>
              <div className="tw-mt-4 tw-inline-flex tw-items-center tw-gap-1 tw-text-xs tw-font-semibold tw-text-emerald-600">
                {t("Bientôt disponible")} →
              </div>
            </div>
          ))}
        </section>

        <div className="tw-mt-10 tw-text-center">
          <Link to="/" className="boost-btn boost-btn-secondary">
            ← {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>
    </main>
  );
}
