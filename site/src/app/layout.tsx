import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { MetaPixel } from "@/components/meta-pixel";
import { SiteChrome } from "@/components/site-chrome";
import { getWebsiteCms } from "@/lib/cms";
import { siteConfig } from "@/lib/site-config";
import "./globals.css";
import "./site.css";
import "./turbo-x.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

function getMetadataBase() {
  try {
    return new URL(siteConfig.url);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const cms = await getWebsiteCms();
  const { general } = cms;

  return {
    metadataBase: getMetadataBase(),
    title: {
      default: general.seoTitle,
      template: `%s | ${general.siteName}`,
    },
    description: general.seoDescription,
    applicationName: general.siteName,
    category: "automotive",
    openGraph: {
      type: "website",
      locale: "pt_PT",
      url: "/",
      siteName: general.siteName,
      title: general.seoTitle,
      description: general.seoDescription,
      images: [
        {
          url: "/images/og-xmotion.webp",
          width: 1200,
          height: 630,
          alt: "BMW M3 em tom azul-violeta, trabalho X-Motion",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: general.seoTitle,
      description: general.seoDescription,
      images: ["/images/og-xmotion.webp"],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#101211",
  colorScheme: "dark",
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "AutoBodyShop",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  image: `${siteConfig.url}/images/og-xmotion.webp`,
  email: siteConfig.email,
  telephone: siteConfig.phone,
  areaServed: siteConfig.serviceAreas.map((city) => ({
    "@type": "City",
    name: city,
  })),
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "08:00",
      closes: "17:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Saturday"],
      opens: "09:00",
      closes: "13:00",
    },
  ],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Serviços de Proteção e Personalização Automóvel",
    itemListElement: [
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "PPF (Paint Protection Film)",
          url: `${siteConfig.url}/servicos/ppf`,
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Car Wrap (Mudança de cor em vinil)",
          url: `${siteConfig.url}/servicos/car-wrap`,
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Color PPF (Película de proteção pigmentada)",
          url: `${siteConfig.url}/servicos/color-ppf`,
        },
      },
      {
        "@type": "Offer",
        itemOffered: {
          "@type": "Service",
          name: "Chrome Delete, óticas e aplicações parciais",
          url: `${siteConfig.url}/servicos/detalhes`,
        },
      },
    ],
  },
  address: {
    "@type": "PostalAddress",
    streetAddress: siteConfig.address.street,
    postalCode: siteConfig.address.postalCode,
    addressLocality: siteConfig.address.city,
    addressRegion: siteConfig.address.region,
    addressCountry: siteConfig.address.country,
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: siteConfig.geo.latitude,
    longitude: siteConfig.geo.longitude,
  },
  hasMap: siteConfig.maps,
  sameAs: [siteConfig.instagram, siteConfig.facebook],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const cms = await getWebsiteCms();
  const dynamicStructuredData = {
    ...structuredData,
    name: cms.general.siteName,
    description: cms.general.seoDescription,
    email: cms.contact.email,
    telephone: cms.contact.phone,
    areaServed: cms.contact.serviceAreas.map((city) => ({
      "@type": "City",
      name: city,
    })),
    address: {
      "@type": "PostalAddress",
      streetAddress: cms.contact.street,
      postalCode: cms.contact.postalCode,
      addressLocality: cms.contact.city,
      addressRegion: siteConfig.address.region,
      addressCountry: siteConfig.address.country,
    },
    hasMap: cms.contact.mapsUrl,
    sameAs: [cms.contact.instagramUrl, cms.contact.facebookUrl],
  };

  return (
    <html lang="pt-PT" className={plusJakartaSans.variable}>
      <body>
        <SiteChrome contact={cms.contact} footer={cms.footer}>
          {children}
        </SiteChrome>
        <MetaPixel pixelId={process.env.NEXT_PUBLIC_META_PIXEL_ID} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(dynamicStructuredData).replace(/</g, "\\u003c"),
          }}
        />
      </body>
    </html>
  );
}

