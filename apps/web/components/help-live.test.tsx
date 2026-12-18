import { describe, it, expect } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

import { HelpLiveProvider } from "./help-live"
import { FroggeHelp } from "./frogge-help"

describe("FroggeHelp", () => {
  it("renders nothing while help is dark, and by default", () => {
    expect(renderToStaticMarkup(<FroggeHelp topic="page.overview" header />)).toBe("")
    expect(
      renderToStaticMarkup(
        <HelpLiveProvider live={false}>
          <FroggeHelp topic="page.overview" header />
        </HelpLiveProvider>
      )
    ).toBe("")
  })
})
