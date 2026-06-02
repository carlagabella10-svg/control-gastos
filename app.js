// Modelo simple de gasto
const STORAGE_KEY = 'expenses_v1'

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,8) }

function getStored() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') } catch(e){ return [] }
}

function saveStored(items){ localStorage.setItem(STORAGE_KEY, JSON.stringify(items)) }

let expenses = getStored()

// DOM
const form = document.getElementById('expense-form')
const listEl = document.getElementById('expenses-list')
const totalEl = document.getElementById('total')
const countEl = document.getElementById('count')
const clearBtn = document.getElementById('clear-form')
const cancelEditBtn = document.getElementById('cancel-edit')
const formTitle = document.getElementById('form-title')
const submitBtn = document.getElementById('submit-btn')
const filterText = document.getElementById('filter-text')
const filterCategory = document.getElementById('filter-category')

function formatCurrency(n){ return Number(n).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €' }

function render(){
  const text = filterText.value.toLowerCase()
  const cat = filterCategory.value
  const filtered = expenses.filter(e => {
    return (e.description.toLowerCase().includes(text)) && (cat === '' || e.category === cat)
  })

  listEl.innerHTML = ''
  filtered.forEach(e => {
    const li = document.createElement('li')
    li.innerHTML = `
      <div>
        <div><strong>${e.description}</strong></div>
        <div class="expense-meta">${e.category} • ${e.date || ''}</div>
      </div>
      <div style="display:flex;align-items:center">
        <div><strong>${formatCurrency(e.amount)}</strong></div>
        <div class="expense-actions">
          <button data-id="${e.id}" class="btn-edit">Editar</button>
          <button data-id="${e.id}" class="btn-delete">Borrar</button>
        </div>
      </div>
    `
    listEl.appendChild(li)
  })

  const sum = expenses.reduce((s, x) => s + Number(x.amount || 0), 0)
  totalEl.textContent = formatCurrency(sum)
  countEl.textContent = expenses.length
  // actualizar gráficos si existen
  if (!window.chartsCreated){
    createCharts()
    window.chartsCreated = true
  }
  updateCharts()
}

function addExpense(data){
  const item = Object.assign({id: uid()}, data)
  expenses.unshift(item)
  saveStored(expenses)
  render()
}

let editingId = null
function startEdit(id){
  const item = expenses.find(e => e.id === id)
  if (!item) return
  editingId = id
  form.description.value = item.description
  form.amount.value = item.amount
  form.category.value = item.category
  form.date.value = item.date
  formTitle.textContent = 'Editar gasto'
  submitBtn.textContent = 'Guardar'
  cancelEditBtn.classList.remove('hidden')
}

function cancelEdit(){
  editingId = null
  form.reset()
  formTitle.textContent = 'Nuevo gasto'
  submitBtn.textContent = 'Agregar gasto'
  cancelEditBtn.classList.add('hidden')
}

function deleteExpense(id){
  expenses = expenses.filter(e => e.id !== id)
  saveStored(expenses)
  render()
}

function editExpense(id, updates){
  expenses = expenses.map(e => e.id === id ? Object.assign({}, e, updates) : e)
  saveStored(expenses)
  render()
}

form.addEventListener('submit', e => {
  e.preventDefault()
  const data = {
    description: form.description.value.trim() || 'Sin descripción',
    amount: parseFloat(form.amount.value) || 0,
    category: form.category.value,
    date: form.date.value || ''
  }
  if (editingId){
    editExpense(editingId, data)
    cancelEdit()
  } else {
    addExpense(data)
  }
  form.reset()
})

clearBtn.addEventListener('click', () => form.reset())

listEl.addEventListener('click', (e) => {
  const id = e.target.dataset.id
  if (!id) return
  if (e.target.classList.contains('btn-delete')){
    if (confirm('Borrar gasto?')) deleteExpense(id)
  } else if (e.target.classList.contains('btn-edit')){
    startEdit(id)
  }
})

cancelEditBtn.addEventListener('click', cancelEdit)

filterText.addEventListener('input', render)
filterCategory.addEventListener('change', render)

// primer render
render()

// --- Charts ---
let charts = {cat: null, months: null}
charts.each = null
const COLORS = ['#6366f1','#ef4444','#f97316','#10b981','#06b6d4','#a78bfa','#f9a8d4']

function getCategoryData(){
  const map = {}
  expenses.forEach(e => { map[e.category] = (map[e.category]||0) + Number(e.amount||0) })
  const labels = Object.keys(map)
  const data = labels.map(l => map[l])
  return {labels,data}
}

function getMonthData(){
  const map = {}
  expenses.forEach(e => {
    const d = e.date || ''
    const key = d ? d.slice(0,7) : 'Sin fecha'
    map[key] = (map[key]||0) + Number(e.amount||0)
  })
  const labels = Object.keys(map).sort()
  const data = labels.map(l => map[l])
  return {labels,data}
}

function createCharts(){
  try{
    const ctxCat = document.getElementById('chart-categories').getContext('2d')
    const catData = getCategoryData()
    charts.cat = new Chart(ctxCat, {
      type: 'pie',
      data: {labels: catData.labels, datasets:[{data: catData.data, backgroundColor: COLORS}]},
      options: {plugins:{legend:{position:'bottom'}}}
    })

    const ctxMonths = document.getElementById('chart-months').getContext('2d')
    const monthData = getMonthData()
    charts.months = new Chart(ctxMonths, {
      type: 'bar',
      data: {labels: monthData.labels, datasets:[{label:'Gastos', data: monthData.data, backgroundColor: 'rgba(99,102,241,0.8)'}]},
      options: {scales:{y:{beginAtZero:true}}, plugins:{legend:{display:false}}}
    })
    // daily chart
    const ctxDaily = document.getElementById('chart-daily').getContext('2d')
    const dailyData = getDailyData()
    charts.daily = new Chart(ctxDaily, {
      type: 'line',
      data: {labels: dailyData.labels, datasets:[{label:'Gasto diario', data: dailyData.data, fill:true, backgroundColor:'rgba(99,102,241,0.12)', borderColor:'rgba(99,102,241,0.95)', tension:0.3}]},
      options: {scales:{y:{beginAtZero:true}}, plugins:{legend:{display:false}}}
    })
    // each expense chart
    const ctxEach = document.getElementById('chart-each').getContext('2d')
    const eachData = getEachData()
    charts.each = new Chart(ctxEach, {
      type: 'bar',
      data: {labels: eachData.labels, datasets:[{label:'Importe', data: eachData.data, backgroundColor: eachData.colors}]},
      options: {scales:{y:{beginAtZero:true}}, plugins:{legend:{display:false}}, responsive:true}
    })
  }catch(e){
    console.warn('No se pudieron crear los charts', e)
  }
}

function updateCharts(){
  try{
    if (charts.cat){
      const c = getCategoryData()
      charts.cat.data.labels = c.labels
      charts.cat.data.datasets[0].data = c.data
      charts.cat.update()
    }
    if (charts.months){
      const m = getMonthData()
      charts.months.data.labels = m.labels
      charts.months.data.datasets[0].data = m.data
      charts.months.update()
    }
    if (charts.daily){
      const d = getDailyData()
      charts.daily.data.labels = d.labels
      charts.daily.data.datasets[0].data = d.data
      charts.daily.update()
    }
    if (charts.each){
      const e = getEachData()
      charts.each.data.labels = e.labels
      charts.each.data.datasets[0].data = e.data
      charts.each.data.datasets[0].backgroundColor = e.colors
      charts.each.update()
    }
  }catch(e){
    console.warn('Error actualizando charts', e)
  }
}

function getEachData(){
  const labels = expenses.map(x => {
    const short = x.description.length > 12 ? x.description.slice(0,12) + '…' : x.description
    return `${short} (${x.date || '—'})`
  })
  const data = expenses.map(x => Number(x.amount||0))
  const colors = expenses.map((_,i)=> COLORS[i % COLORS.length])
  return {labels,data,colors}
}

function getDailyData(){
  const days = 30
  const map = {}
  const today = new Date()
  for (let i = days-1; i >= 0; i--){
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = d.toISOString().slice(0,10)
    map[key] = 0
  }
  expenses.forEach(e => {
    const key = e.date || ''
    if (!key) return
    if (map[key] !== undefined) map[key] += Number(e.amount||0)
  })
  const labels = Object.keys(map)
  const data = labels.map(l => map[l])
  return {labels,data}
}
