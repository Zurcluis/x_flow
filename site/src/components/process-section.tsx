import { defaultWebsiteCmsDocument, type WebsiteProcessConfig } from "@/lib/cms";

type ProcessSectionProps = {
  config?: WebsiteProcessConfig;
  eyebrow?: string;
};

export function ProcessSection({
  config = defaultWebsiteCmsDocument.process,
  eyebrow,
}: ProcessSectionProps = {}) {
  if (!config.enabled) return null;

  return (
    <section className="process section-pad">
      <div className="section-heading">
        <div>
          <span className="eyebrow">{eyebrow ?? config.eyebrow}</span>
          <h2>
            {config.titleLine1}
            <br />
            <em>{config.titleEmphasis}</em>
          </h2>
        </div>
        <p>
          {config.descriptionLine1}
          <br />
          {config.descriptionLine2}
        </p>
      </div>
      <div className="process-grid">
        {config.steps.map((step) => (
          <div className="process-item" key={step.index}>
            <span className="process-index">{step.index}</span>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
