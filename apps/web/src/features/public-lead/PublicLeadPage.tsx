import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { PublicLeadForm } from "@/features/public-lead/PublicLeadForm"
import {
  PublicFaqSection,
  PublicFormatsSection,
  PublicHero,
  PublicPortfolioSection,
  PublicProcessSection,
  PublicServicePrices,
  PublicSiteFooter,
} from "@/features/public-site/PublicLandingSections"
import { getPublicServicePrices } from "@/features/public-site/public-service-prices.api"

export const PublicLeadPage = () => {
  const [selectedService, setSelectedService] = useState("")
  const pricesQuery = useQuery({
    queryKey: ["public-service-prices"],
    queryFn: getPublicServicePrices,
    staleTime: 60_000,
    retry: 1,
  })
  const prices = pricesQuery.data?.items ?? []

  return (
    <main className="public-site">
      <PublicHero />
      <PublicServicePrices
        items={prices}
        isLoading={pricesQuery.isPending}
        isError={pricesQuery.isError}
        onChoose={setSelectedService}
      />
      <PublicFormatsSection />
      <PublicPortfolioSection />
      <PublicProcessSection />
      <PublicFaqSection />
      <PublicLeadForm
        selectedService={selectedService}
        serviceOptions={prices.map((item) => item.title)}
        onSelectService={setSelectedService}
      />
      <PublicSiteFooter />
    </main>
  )
}
