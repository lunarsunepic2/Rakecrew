(() => {
  const endpoint = 'https://rakecrew-test.pages.dev/website'
  const labels = {cleaning:'Cleaning', garden:'Gardening'}
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483646;padding:9px 14px;border-radius:18px;background:#ffedbd;color:#173629;font:600 14px Arial;display:flex;align-items:center;gap:10px;box-shadow:0 2px 12px #0002'
  bar.textContent = 'Test mode'
  document.body.append(bar)
  for(const a of document.querySelectorAll('a[href]:not([href^="#"])')){
    a.removeAttribute('href')
    a.setAttribute('aria-disabled','true')
  }
  for (const form of document.querySelectorAll('form[data-delivery]')) {
    const type = form.dataset.delivery
    const submit = form.querySelector('[type=submit]')
    if (!Object.hasOwn(labels,type)) {
      submit.disabled = true
      submit.textContent = 'Unavailable in test mode'
      form.addEventListener('submit',e=>e.preventDefault())
      continue
    }
    form.action = endpoint
    form.enctype = 'application/x-www-form-urlencoded'
    form.autocomplete = 'off'
    form.elements.name.autocomplete='off'
    form.elements.postcode.autocomplete='off'
    for(const input of form.querySelectorAll('input[name^="_"]')) input.disabled=true
    form.elements.email.value = 'sales@rakecrew.com'
    form.elements.email.readOnly = true
    form.elements.name.value = 'Test customer'
    form.elements.postcode.value = type === 'garden' ? 'SO14 1AA' : 'BA2 4DW'
    form.elements.postcode.pattern = '[a-zA-Z]{1,2}[0-9][a-zA-Z0-9]? ?[0-9][a-zA-Z]{2}'
    form.elements.postcode.title = 'Enter a full UK postcode'
    const note = form.querySelector('p')
    note.textContent = 'Test only · Use fictional details. Notifications go to the sales inbox. No real booking or charge.'
    for(const [name,value] of Object.entries({category:labels[type],requestId:crypto.randomUUID()})) {
      const field = document.createElement('input')
      field.type='hidden'
      field.name=name
      field.value=value
      form.append(field)
    }
    submit.textContent = 'Submit test quote request →'
    form.addEventListener('submit',e=>{
      if(!form.elements.name.value.trim()||submit.disabled){e.preventDefault();return}
      submit.disabled=true
    })
    window.addEventListener('pageshow',()=>{submit.disabled=false})
    const action = document.createElement('button')
    action.type='button'
    action.textContent=labels[type]
    action.style.cssText='background:#123e34;color:white;border-radius:12px;font:600 14px Arial;padding:10px'
    action.onclick=()=>{form.closest('dialog').showModal()}
    bar.append(action)
  }
})()
