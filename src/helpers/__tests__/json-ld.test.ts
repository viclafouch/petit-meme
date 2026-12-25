import { describe, expect, it } from 'vitest'
import { serializeJsonLd } from '~/helpers/json-ld'

describe('serializeJsonLd', () => {
  it('should keep a closing script tag in a title from ending the script', () => {
    const serialized = serializeJsonLd({
      name: '</script><script>alert(1)</script>'
    })

    expect(serialized).not.toContain('<')
    expect(serialized).toBe(
      '{"name":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}'
    )
  })
})
