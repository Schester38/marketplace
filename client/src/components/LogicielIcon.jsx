export default function LogicielIcon({
  app,
  className = "tw-h-14 tw-w-14",
  textClassName = "tw-text-2xl",
}) {
  if (app.image) {
    return (
      <img
        src={app.image}
        alt={app.name}
        loading="lazy"
        className={`${className} tw-rounded-xl tw-object-cover tw-shadow-lg`}
      />
    );
  }
  return (
    <div
      className={`tw-flex ${className} tw-items-center tw-justify-center tw-rounded-xl tw-bg-gradient-to-br ${app.accent} ${textClassName} tw-shadow-lg`}
      aria-hidden="true"
    >
      {app.icon}
    </div>
  );
}
