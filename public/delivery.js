// Keep all four forms on the site. Only a positive provider acknowledgement
// should take a visitor to the confirmation page.
for (const form of document.querySelectorAll('form[data-delivery]')) {
  const button = form.querySelector('[type=submit]')
  const message = form.querySelector('[role=status]')
  const submitLabel = button.textContent
  const page = form.dataset.delivery
  const reset = () => {
    button.disabled = false
    button.textContent = submitLabel
    form.removeAttribute('aria-busy')
  }
  window.addEventListener('pageshow', reset)
  function warn(text) {
    message.hidden = false
    message.textContent = text
    message.scrollIntoView({block: 'nearest'})
  }
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (button.disabled || form.elements.namedItem('_honey').value) return
    if (location.protocol === 'file:') {
      warn('The offline copy cannot send forms. Open the website or contact sales@rakecrew.com.')
      return
    }
    const data = new FormData(form)
    const attachment = data.get('attachment')
    if (attachment && !attachment.name) data.delete('attachment')
    message.hidden = true
    button.disabled = true
    button.textContent = 'Sending…'
    form.setAttribute('aria-busy', 'true')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 90000)
    const waiting = setTimeout(() => {button.textContent = 'Still sending…'}, 8000)
    try {
      const response = await fetch(form.action, {
        method: 'POST', body: data, headers: {Accept:'application/json'},
        signal: controller.signal, credentials:'omit'
      })
      if (!response.ok) throw new Error('Provider unavailable')
      const result = await response.json()
      if (result.success !== true && result.success !== 'true') throw new Error('Unconfirmed')
      location.assign(new URL('thanks.html?form='+encodeURIComponent(page), location.href))
    } catch {
      reset()
      warn('We couldn’t confirm delivery. Your details are still here. Please try again later or email sales@rakecrew.com.')
    } finally {
      clearTimeout(timer)
      clearTimeout(waiting)
    }
  })
}
