import { fetchJson } from "@/lib/fetchJson"

export type LeadEstimateRules = {
  enabled: boolean
  baseAmountKopecks: string | null
  amountPerPageKopecks: string | null
  amountPerFeatureKopecks: string | null
  amountPerIntegrationKopecks: string | null
  baseWorkDays: number | null
  workDaysPerPage: number | null
  workDaysPerFeature: number | null
  workDaysPerIntegration: number | null
}

export const emptyLeadEstimateRules: LeadEstimateRules = {
  enabled: false,
  baseAmountKopecks: null,
  amountPerPageKopecks: null,
  amountPerFeatureKopecks: null,
  amountPerIntegrationKopecks: null,
  baseWorkDays: null,
  workDaysPerPage: null,
  workDaysPerFeature: null,
  workDaysPerIntegration: null,
}

export const getLeadEstimateRules = async () =>
  fetchJson<{ rules: LeadEstimateRules }>("/api/workspace/lead-estimate-rules")

export const saveLeadEstimateRules = (rules: LeadEstimateRules) =>
  fetchJson<{ rules: LeadEstimateRules }>("/api/workspace/lead-estimate-rules", {
    method: "PUT",
    body: rules,
  })

export type PublicLeadEstimateRules = LeadEstimateRules & { disclaimer: string }

export const getPublicLeadEstimateRules = async () =>
  fetchJson<PublicLeadEstimateRules>("/api/public/lead-estimate-rules")

export const calculateLeadEstimate = ({
  rules,
  servicePriceKopecks,
  pageCount,
  featureCount,
  integrationCount,
}: {
  rules: LeadEstimateRules | null | undefined
  servicePriceKopecks: string | null
  pageCount: number
  featureCount: number
  integrationCount: number
}) => {
  if (!rules?.enabled) return null
  const baseAmount = servicePriceKopecks ?? rules.baseAmountKopecks
  const rates = [rules.amountPerPageKopecks, rules.amountPerFeatureKopecks, rules.amountPerIntegrationKopecks]
  const days = [rules.baseWorkDays, rules.workDaysPerPage, rules.workDaysPerFeature, rules.workDaysPerIntegration]
  if (baseAmount === null || rates.some((rate) => rate === null) || days.some((day) => day === null)) return null
  const amount = BigInt(baseAmount)
    + BigInt(rules.amountPerPageKopecks!) * BigInt(pageCount)
    + BigInt(rules.amountPerFeatureKopecks!) * BigInt(featureCount)
    + BigInt(rules.amountPerIntegrationKopecks!) * BigInt(integrationCount)
  const workDays = rules.baseWorkDays!
    + rules.workDaysPerPage! * pageCount
    + rules.workDaysPerFeature! * featureCount
    + rules.workDaysPerIntegration! * integrationCount
  return { amountKopecks: amount.toString(), workDays }
}
