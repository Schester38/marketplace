import { Link, Navigate } from "react-router-dom";
import Seo from "../components/Seo.jsx";
import LogicielIcon from "../components/LogicielIcon.jsx";
import { BASE_URL } from "../config.js";
import { useLang } from "../i18n.jsx";
import { LOGICIELS, LOGICIEL_ORDER } from "../data/logiciels.js";

function InfoRow({ label, value }) {
  return (
    <div className="boost-stat">
      <span className="boost-stat-label">{label}</span>
      <span className="boost-stat-value">{value}</span>
    </div>
  );
}

export default function LogicielDetail({ slug }) {
  const { t } = useLang();
  const app = LOGICIELS[slug];
  if (!app) return <Navigate to="/logiciels" replace />;
  const others = LOGICIEL_ORDER.filter((s) => s !== slug).map((s) => LOGICIELS[s]);

  return (
    <main className="boost-page">
      <Seo
        title={t(app.seoTitle)}
        description={t(app.seoDescription)}
        ogImage={app.image ? `${BASE_URL}${app.image}` : undefined}
      />
      <div className="boost-shell">
        <Link to="/logiciels" className="boost-link">
          ← {t("Retour aux logiciels")}
        </Link>

        <section className="boost-hero boost-fade-up tw-mt-4">
          <div className="boost-hero-grid tw-absolute tw-inset-0" aria-hidden="true" />
          <span className="boost-orb boost-orb-a" aria-hidden="true" />
          <span className="boost-orb boost-orb-b" aria-hidden="true" />
          <div className="boost-hero-inner">
            <div className="tw-min-w-0">
              <span className="boost-eyebrow">
                <span className="tw-h-3.5 tw-w-3.5 tw-flex-none">💻</span>
                {t("Logiciels")}
              </span>
              <div className="tw-mt-6 tw-flex tw-items-center tw-gap-4">
                <LogicielIcon
                  app={app}
                  className="tw-h-16 tw-w-16 tw-flex-none"
                  textClassName="tw-text-3xl"
                />
                <h1 className="boost-title tw-mt-0 tw-min-w-0">{t(app.title)}</h1>
              </div>
              <p className="boost-lead tw-text-base tw-font-semibold tw-text-sky-100">
                {t(app.tagline)}
              </p>
              <p className="boost-lead">{t(app.longDescription)}</p>
              <div className="tw-mt-6 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
                <a
                  href={app.download.href}
                  download={app.download.file}
                  className="boost-btn boost-btn-light"
                >
                  {t(app.download.label)}
                </a>
                {app.download.alt ? (
                  <a
                    href={app.download.alt.href}
                    download={app.download.alt.file}
                    className="boost-btn boost-btn-ghost"
                  >
                    {t("Télécharger la version 32 bits")}
                  </a>
                ) : null}
              </div>
              <p className="boost-hero-note tw-mt-3">
                {t("APK officiel, signé et sans publicité.")}
              </p>
            </div>

            <aside className="boost-glass">
              <span className="boost-glass-badge">{t("Téléchargement gratuit")}</span>
              <h2 className="tw-mt-3 tw-text-lg tw-font-black">{t("Informations")}</h2>
              <div className="tw-mt-4 tw-grid tw-gap-2">
                <InfoRow label={t("Version")} value={app.version} />
                <InfoRow label={t("Plateforme")} value={t("Android")} />
                <InfoRow label={t("Taille")} value={t(app.size)} />
                <InfoRow label={t("Connexion")} value={t(app.connection)} />
                <InfoRow label={t("Prix")} value={t("Gratuit")} />
              </div>
            </aside>
          </div>
        </section>

        <section className="tw-mt-8">
          <span className="boost-kicker">{t("Présentation")}</span>
          <h2 className="boost-section-title">{t("Fonctionnalités")}</h2>
          <div className="tw-mt-4 tw-grid tw-gap-3 sm:tw-grid-cols-2">
            {app.features.map((feature) => (
              <div
                key={feature}
                className="boost-card boost-card-pad tw-flex tw-items-start tw-gap-3"
              >
                <span className="tw-flex tw-h-8 tw-w-8 tw-flex-none tw-items-center tw-justify-center tw-rounded-full tw-bg-emerald-500/10 tw-text-sm tw-font-black tw-text-emerald-600">
                  ✓
                </span>
                <p className="tw-text-sm tw-font-semibold tw-leading-6 tw-text-[var(--boost-text)]">
                  {t(feature)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="boost-card boost-card-pad tw-mt-8">
          <span className="boost-kicker">{t("Téléchargement")}</span>
          <h2 className="boost-section-title">{t(app.title)}</h2>
          <p className="boost-section-lead">
            {t(app.requirement)} · {t(app.size)}
          </p>
          <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <a
              href={app.download.href}
              download={app.download.file}
              className="boost-btn boost-btn-primary"
            >
              {t(app.download.label)}
            </a>
            {app.download.alt ? (
              <a
                href={app.download.alt.href}
                download={app.download.alt.file}
                className="boost-btn boost-btn-secondary"
              >
                {t("Télécharger la version 32 bits")}
              </a>
            ) : null}
          </div>
          <p className="tw-mt-3 tw-text-xs tw-text-[var(--boost-muted)]">
            {t(
              "L'installation peut demander l'autorisation d'installer des applications depuis votre navigateur."
            )}
          </p>
        </section>

        {others.length ? (
          <section className="tw-mt-8">
            <h2 className="boost-section-title">{t("Autres logiciels")}</h2>
            <div className="tw-mt-4 tw-grid tw-gap-4 sm:tw-grid-cols-2">
              {others.map((other) => (
                <Link
                  key={other.slug}
                  to={other.path}
                  className="boost-card boost-card-pad tw-flex tw-items-center tw-gap-4 tw-no-underline tw-transition hover:-tw-translate-y-1"
                >
                  <LogicielIcon app={other} />
                  <div className="tw-min-w-0 tw-flex-1">
                    <h3 className="boost-card-title">{t(other.title)}</h3>
                    <p className="tw-mt-1 tw-text-sm tw-text-[var(--boost-muted)]">
                      {t(other.tagline)}
                    </p>
                    <span className="boost-link tw-mt-2">{t("Voir la présentation")} →</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        <div className="tw-mt-10 tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-3">
          <Link to="/logiciels" className="boost-btn boost-btn-secondary">
            ← {t("Retour aux logiciels")}
          </Link>
          <Link to="/" className="boost-btn boost-btn-secondary">
            {t("Retour à l'accueil")}
          </Link>
        </div>
      </div>
    </main>
  );
}
