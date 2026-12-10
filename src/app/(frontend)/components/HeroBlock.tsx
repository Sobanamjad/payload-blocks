import type { Page } from '@/payload-types'
import { RichText } from '@payloadcms/richtext-lexical/react'
import Image from 'next/image'

type HeroBlockType = Extract<NonNullable<Page['layout']>[number], { blockType: 'hero' }>

export default function HeroBlock({ block }: { block: HeroBlockType }) {
  const image = typeof block.image === 'object' ? block.image : undefined
  return (
    <div>
      <h1>{block.heading}</h1>
      <RichText data={block.subheading} />
      {image?.url && <Image src={image.url} alt={image.alt} width={600} height={800} priority />}
      <a href={block.cta_button.url}>{block.cta_button.label}</a>
    </div>
  )
}
