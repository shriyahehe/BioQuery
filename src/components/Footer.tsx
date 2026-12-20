import { ArrowUpRight } from 'lucide-react'

function Footer() {
  return (
    <footer id="contact" className="bq-footer px-4 pb-7 pt-10 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-col gap-8 border-t pt-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[520px]">
            <a href="/" className="inline-flex items-center gap-2.5" aria-label="BioQuery home">
              <img src="/bioquery-logo.webp" alt="" className="h-9 w-6 object-contain" />
              <span className="text-[18px] font-semibold tracking-[-.03em]">BioQuery</span>
            </a>
            <p className="bq-section-copy mt-4 max-w-[430px] text-[13px] leading-6">
              A focused workspace for searching scientific literature, analyzing evidence, and planning research.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 text-[13px]">
            <a href="#workflow" className="bq-nav-link">How it works</a>
            <a href="mailto:shriya.bioquery@gmail.com" className="bq-footer-contact inline-flex items-center gap-1 font-semibold underline decoration-current underline-offset-4">shriya.bioquery@gmail.com <ArrowUpRight size={13} /></a>
            <a href="/workspace" className="bq-nav-link">Workspace</a>
          </div>
        </div>
        <div className="bq-footer-bottom mt-8 flex flex-col gap-2 border-t pt-5 text-[12px] sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} BioQuery</span>
          <span>Built for careful scientific exploration</span>
        </div>
      </div>
    </footer>
  )
}

export default Footer
