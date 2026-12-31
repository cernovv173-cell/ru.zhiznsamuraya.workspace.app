import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { PublicLeadForm } from "@/features/public-lead/PublicLeadForm"
import { getPublicHomepageAnnouncement } from "@/features/homepage-announcement/homepage-announcement.api"
import { HomepagePromotion } from "@/features/public-site/HomepagePromotion"
import { PublicSeasonalShowcase } from "@/features/public-site/PublicSeasonalShowcase"
import {
  PublicArticlesSection,
  PublicReviewsSection,
} from "@/features/public-site/PublicEditorialSections"
import { applyHomepagePromotion } from "@/features/public-site/homepagePromotion"
import {
  preventPublicTextCopy,
  PublicBackToTop,
} from "@/features/public-site/PublicSiteUtilities"
import {
  PublicFaqSection,
  PublicFormatsSection,
  PublicHero,
  PublicPortfolioSection,
  PublicProcessSection,
  PublicServicePrices,
  PublicSiteFooter,
} from "@/features/public-site/PublicLandingSections"
import { getPublicPortfolio } from "@/features/public-site/public-portfolio.api"
import { getPublicServicePrices } from "@/features/public-site/public-service-prices.api"
import { getPublicLeadEstimateRules } from "@/features/workspace/lead-estimate.api"

export const PublicLeadPage = () => {
  const [selectedService, setSelectedService] = useState("")
  const pricesQuery = useQuery({
    queryKey: ["public-service-prices"],
    queryFn: getPublicServicePrices,
    staleTime: 60_000,
    retry: 1,
  })
  const portfolioQuery = useQuery({
    queryKey: ["public-portfolio"],
    queryFn: getPublicPortfolio,
    staleTime: 60_000,
    retry: 1,
  })
  const announcementQuery = useQuery({
    queryKey: ["public-homepage-announcement"],
    queryFn: getPublicHomepageAnnouncement,
    staleTime: 30_000,
    retry: 1,
  })
  const estimateRulesQuery = useQuery({
    queryKey: ["public-lead-estimate-rules"],
    queryFn: getPublicLeadEstimateRules,
    staleTime: 30_000,
    retry: 1,
  })
  const prices = pricesQuery.data?.items ?? []
  const displayPrices = applyHomepagePromotion(prices)
  const portfolioItems = portfolioQuery.data?.items ?? []

  return (
    <main className="public-site" onCopy={preventPublicTextCopy}>
      <PublicHero />
      <HomepagePromotion
        items={displayPrices}
        isLoading={pricesQuery.isPending}
        isError={pricesQuery.isError}
      />
      <PublicSeasonalShowcase
        holidayActive={Boolean(announcementQuery.data?.holiday)}
        services={prices}
        servicesLoading={pricesQuery.isPending}
        servicesError={pricesQuery.isError}
        portfolio={portfolioItems}
        portfolioLoading={portfolioQuery.isPending}
        portfolioError={portfolioQuery.isError}
        onChooseService={setSelectedService}
      />
      <PublicServicePrices
        items={displayPrices}
        announcement={announcementQuery.data?.announcement ?? null}
        isLoading={pricesQuery.isPending}
        isError={pricesQuery.isError}
        onChoose={setSelectedService}
      />
      <PublicFormatsSection
        items={displayPrices}
        isLoading={pricesQuery.isPending}
        isError={pricesQuery.isError}
        onChoose={setSelectedService}
      />
      <PublicPortfolioSection
        items={portfolioItems}
        isLoading={portfolioQuery.isPending}
        isError={portfolioQuery.isError}
      />
      <PublicReviewsSection />
      <PublicProcessSection />
      <PublicArticlesSection />
      <PublicFaqSection />
      <PublicLeadForm
        selectedService={selectedService}
        serviceOptions={prices}
        estimateRules={estimateRulesQuery.data}
        onSelectService={setSelectedService}
      />
      <PublicSiteFooter />
      <PublicBackToTop />
    </main>
  )
}
