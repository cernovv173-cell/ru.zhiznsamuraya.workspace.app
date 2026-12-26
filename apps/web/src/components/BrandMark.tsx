type BrandMarkProps = {
  className?: string
}

export const BrandMark = ({ className = "" }: BrandMarkProps) => (
  <span className={`brand-symbol ${className}`} aria-hidden="true">
    <img src="/brand-mark.png" alt="" />
  </span>
)
