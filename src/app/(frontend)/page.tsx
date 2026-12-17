import { headers as getHeaders } from 'next/headers.js'
import { getPayload } from 'payload'
import React from 'react'

import type { Page } from '@/payload-types'
import config from '@/payload.config'
import './styles.css'
import HeroBlock from './components/HeroBlock'
import TestimonialBlock from './components/TestimonialBlock'

type LayoutBlock = NonNullable<Page['layout']>[number]

export default async function HomePage() {
  const headers = await getHeaders()
  const payloadConfig = await config
  const payload = await getPayload({ config: payloadConfig })
  await payload.auth({ headers })

  const {
    docs: [page],
  } = await payload.find({
    collection: 'pages',
    where: {
      slug: { equals: 'landing-page' },
    },
  })

  const renderBlock = (block: LayoutBlock) => {
    switch (block.blockType) {
      case 'hero':
        return <HeroBlock block={block} key={block.id} />
      case 'testimonial':
        return <TestimonialBlock block={block} key={block.id} />
      default:
        return null
    }
  }

  if (!page) {
    return <div>Page not Found</div>
  }

  return (
    <div>
      {page.title}
      <div className="page">{page.layout?.map((block) => renderBlock(block))}</div>
    </div>
  )
}
