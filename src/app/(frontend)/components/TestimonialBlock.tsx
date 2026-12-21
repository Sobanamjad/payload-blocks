import type { Page } from '@/payload-types'
import Image from 'next/image'

type TestimonialBlockType = Extract<NonNullable<Page['layout']>[number], { blockType: 'testimonial' }>

export default function TestimonialBlock({ block }: { block: TestimonialBlockType }) {
  const avatar = typeof block.author.avatar === 'object' ? block.author.avatar : undefined

  const renderStars = (rating: number | null | undefined) => {
    const numericRating = rating ?? 5
    return Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < numericRating ? 'text-yellow-400' : 'text-gray-300'}>
        ★
      </span>
    ))
  }

  return (
    <div className="bg-gray-50 p-8 rounded-lg my-8">
      <div className="max-w-2xl mx-auto text-center">
        <div className="text-4xl text-gray-300 mb-4">&ldquo;</div>
        <p className="text-xl text-gray-700 italic mb-6">{block.quote}</p>
        <div className="flex items-center justify-center gap-4">
          {avatar?.url && (
            <div className="relative w-16 h-16 rounded-full overflow-hidden">
              <Image
                src={avatar.url}
                alt={block.author.name}
                fill
                className="object-cover"
              />
            </div>
          )}
          <div className="text-left">
            <p className="font-semibold text-gray-900">{block.author.name}</p>
            {block.author.role && (
              <p className="text-sm text-gray-600">{block.author.role}</p>
            )}
            <div className="mt-1">{renderStars(block.rating)}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
