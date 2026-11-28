import { Plus } from "lucide-react";
import { defaultWebsiteCmsDocument, type WebsiteFaqConfig } from "@/lib/cms";

type FAQSectionProps = {
  config?: WebsiteFaqConfig;
  eyebrow?: string;
  limit?: number;
};

export function FAQSection({
  config = defaultWebsiteCmsDocument.faq,
  eyebrow,
  limit,
}: FAQSectionProps = {}) {
  if (!config.enabled) return null;

  const visibleItems = config.items.filter((item) => item.visible);
  const visibleQuestions =
    typeof limit === "number" ? visibleItems.slice(0, limit) : visibleItems;

  if (visibleQuestions.length === 0) return null;

  const faqStructuredData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: visibleQuestions.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <section className="faq-section light-section section-pad">
      <div>
        <span className="eyebrow">{eyebrow ?? config.eyebrow}</span>
        <h2>
          {config.titleLine1}
          <br />
          <span>{config.titleLine2}</span>
        </h2>
        <p>
          {config.descriptionLine1}
          <br />
          {config.descriptionLine2}
        </p>
      </div>
      <div className="faq-list">
        {visibleQuestions.map((item) => (
          <details key={item.id}>
            <summary>
              {item.question}
              <Plus size={19} aria-hidden="true" />
            </summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqStructuredData).replace(/</g, "\\u003c"),
        }}
      />
    </section>
  );
}
