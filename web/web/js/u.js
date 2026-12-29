/* Player profile: rating curve, live boards and a paged game history from /api/profile. */
document.addEventListener('DOMContentLoaded', () => {
  const page = document.querySelector('[data-profile-page]')
  const username = location.pathname.match(/^\/@\/([a-zA-Z0-9_-]+)\/?$/)?.[1]
  if (!page || !username) return
  const text = JSON.parse(page.querySelector('[data-profile-copy]').textContent)
  const locale = {en: 'en-GB', es: 'es-ES', zh: 'zh-CN'}[document.documentElement.lang] || 'en-GB'
  const field = name => page.querySelector('[data-profile="' + name + '"]')
  const api = '/api/profile/' + username
  let profile, filter = 'all', next = null, request = 0

  function make(tag, className, content) {
    const el = document.createElement(tag)
    if (className) el.className = className
    if (content != null) el.textContent = content
    return el
  }
  function draw(tag, attributes) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value)
    return el
  }
  const day = value => new Date(value).toLocaleDateString(locale, {day: 'numeric', month: 'short', year: 'numeric'})
  const signed = value => value > 0 ? '+' + value : value < 0 ? '−' + -value : '±0'
  const clock = game => (game.minutes < 1 ? Math.round(game.minutes * 60) + '″' : game.minutes) + '+' + game.increment
  const rival = game => (game.rival || text.guest).replace(/^Swift · /, 'Swift · ' + text.level + ' ')
  const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, name) => values[name])
  async function get(url) {
    const response = await fetch(url, {cache: 'no-store'})
    if (!response.ok) throw Error('Profile request failed')
    return response.json()
  }

  function showIdentity() {
    document.title = profile.username + ' · ChessiL'
    field('username').textContent = profile.username
    field('avatar').textContent = profile.username[0].toUpperCase()
    if (profile.created) field('since').textContent = text.since + ' ' + new Date(profile.created).toLocaleDateString(locale, {month: 'long', year: 'numeric'})
    field('own').hidden = !profile.own
    field('other').hidden = profile.own || profile.fairPlay.status === 'bot'
  }

  function showRating() {
    const {current, deviation, peak, month, games} = profile.rating
    field('rating').textContent = current ?? '—'
    field('deviation').textContent = deviation ? '±' + deviation : ''
    field('peak').textContent = peak ?? '—'
    field('month').textContent = month == null ? '—' : signed(month)
    field('month').dataset.trend = Math.sign(month || 0)
    field('rated').textContent = games.toLocaleString(locale)
  }

  function showCurve() {
    const host = field('curve'), points = profile.rating.points
    host.replaceChildren()
    if (points.length < 2) {
      host.append(make('p', 'profile-empty', profile.own ? text.noCurve : text.noCurveOther))
      return
    }
    const width = host.clientWidth, height = host.clientHeight, right = width - 44, top = 14, bottom = height - 24
    const values = points.map(point => point.rating)
    const step = [10, 20, 50, 100, 200, 500].find(size => (Math.max(...values) - Math.min(...values)) / size <= 3) || 1000
    const low = Math.floor((Math.min(...values) - 1) / step) * step, high = Math.ceil((Math.max(...values) + 1) / step) * step
    const x = index => 6 + index * (right - 12) / (points.length - 1)
    const y = value => bottom - (value - low) * (bottom - top) / (high - low)
    const svg = draw('svg', {viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true'})
    for (let value = low; value <= high; value += step) {
      svg.append(draw('line', {class: 'curve-grid', x1: 0, x2: right, y1: y(value), y2: y(value)}))
      const label = draw('text', {class: 'curve-label', x: width, y: y(value) + 4, 'text-anchor': 'end'})
      label.textContent = value
      svg.append(label)
    }
    const line = points.map((point, index) => (index ? 'L' : 'M') + x(index) + ' ' + y(point.rating)).join('')
    const last = points.length - 1
    svg.append(draw('path', {class: 'curve-area', d: `${line}L${x(last)} ${bottom}L${x(0)} ${bottom}Z`}), draw('path', {class: 'curve-line', d: line}))
    const dates = [[1, 0, 'start'], [last, right, 'end']]
    for (const [index, at, anchor] of last > 1 ? dates : dates.slice(1)) {
      const label = draw('text', {class: 'curve-label', x: at, y: height - 4, 'text-anchor': anchor})
      label.textContent = day(points[index].date)
      svg.append(label)
    }
    const guide = draw('line', {class: 'curve-guide', y1: top, y2: bottom})
    const dot = draw('circle', {class: 'curve-dot', r: 5})
    svg.append(guide, dot)
    const tip = make('p', 'curve-tip'), value = make('strong'), when = make('span')
    tip.setAttribute('role', 'status')
    tip.append(value, when)
    let selected = last
    function select(index, visible) {
      selected = Math.max(0, Math.min(last, index))
      const point = points[selected]
      for (const end of ['x1', 'x2']) guide.setAttribute(end, x(selected))
      dot.setAttribute('cx', x(selected))
      dot.setAttribute('cy', y(point.rating))
      guide.style.display = tip.style.display = visible ? '' : 'none'
      if (!visible) return
      value.textContent = point.rating
      when.textContent = point.date ? day(point.date) : text.start
      tip.style.left = Math.max(55, Math.min(width - 55, x(selected))) + 'px'
    }
    svg.addEventListener('pointermove', event => {
      const scale = width / svg.getBoundingClientRect().width
      select(Math.round((event.offsetX * scale - 6) / (right - 12) * last), true)
    })
    svg.addEventListener('pointerleave', () => select(last, false))
    host.tabIndex = 0
    host.onkeydown = event => {
      const move = {ArrowLeft: -1, ArrowRight: 1}[event.key]
      if (!move) return
      event.preventDefault()
      select(selected + move, true)
    }
    host.onblur = () => select(last, false)
    host.append(svg, tip)
    select(last, false)
  }

  function showRecord() {
    const host = field('record'), outcomes = ['win', 'draw', 'loss']
    const speeds = Object.keys(text.speeds).filter(speed => profile.record[speed])
    host.replaceChildren()
    if (!speeds.length) return host.append(make('p', 'profile-empty', text.noRecord))
    const totals = {win: 0, draw: 0, loss: 0}
    for (const speed of speeds) for (const outcome of outcomes) totals[outcome] += profile.record[speed][outcome]
    const summary = make('dl', 'record-total')
    for (const outcome of outcomes) {
      const item = make('div')
      item.dataset.outcome = outcome
      item.append(make('dt', '', text.filters[outcome]), make('dd', '', totals[outcome].toLocaleString(locale)))
      summary.append(item)
    }
    const list = make('ul', 'record-speeds')
    for (const speed of speeds) {
      const results = profile.record[speed], row = make('li'), bar = make('span', 'record-bar')
      for (const outcome of outcomes) {
        if (!results[outcome]) continue
        const part = make('i')
        part.dataset.outcome = outcome
        part.style.flexGrow = results[outcome]
        bar.append(part)
      }
      const detail = outcomes.map(outcome => text.filters[outcome] + ' ' + results[outcome]).join(' · ')
      bar.setAttribute('role', 'img')
      bar.setAttribute('aria-label', detail)
      bar.title = detail
      row.append(make('strong', '', text.speeds[speed]), make('span', 'record-count', outcomes.map(outcome => results[outcome].toLocaleString(locale)).join(' / ')), bar)
      list.append(row)
    }
    host.append(summary, list)
  }

  function showFairPlay() {
    const report = profile.fairPlay, known = report.warning != null && report.status !== 'bot'
    field('fair').dataset.status = report.status
    field('fair-status').textContent = text.fairStatus[report.status] || text.fairStatus['insufficient-data']
    field('fair-warning').textContent = known ? report.warning + ' / 100' : '—'
    field('fair-rate').textContent = report.flaggedRate == null ? '—' : report.flaggedRate.toLocaleString(locale, {maximumFractionDigits: 1}) + '%'
    field('fair-coverage').textContent = report.status === 'bot' ? '' : fill(known ? text.coverage : text.pending,
      {observed: report.observedGames, moves: report.comparedMoves, flagged: report.flaggedGames, analysed: report.analysedGames})
  }

  const turnLabel = game => profile.own ? (game.turn === game.side ? text.yourTurn : text.theirTurn) : (game.turn === 'w' ? text.white : text.black)
  let shown = null
  function showActive(games) {
    const host = field('active'), ids = games.map(game => game.id).join()
    if (ids !== shown) {
      shown = ids
      host.replaceChildren(...games.map(game => {
        const item = make('li'), link = make('a', 'active-game'), board = make('span', 'live-board')
        link.href = '/game/' + game.id + '?s=' + game.side
        board.dataset.liveBoard = game.id
        board.dataset.orientation = game.side
        const heading = make('span', 'active-game-title')
        heading.append(make('strong', '', rival(game)), make('small', '', game.rivalRating ?? ''))
        link.append(heading, board, make('span', 'active-game-turn'), make('small', '', clock(game) + ' · ' + (game.rated ? text.ratedGame : text.casual)))
        item.append(link)
        return item
      }))
      if (!games.length) host.append(make('li', 'profile-empty', text.noActive))
      window.ChessilLiveGames?.hydrate(host)
    }
    host.querySelectorAll('.active-game').forEach((link, index) => {
      link.classList.toggle('is-your-turn', profile.own && games[index].turn === games[index].side)
      link.querySelector('.active-game-turn').textContent = turnLabel(games[index])
    })
  }

  // Final positions are worked out here, and only for rows that scroll into view.
  const thumbnails = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      thumbnails.unobserve(entry.target)
      const {moves, side} = entry.target.game, root = make('cg-board'), fen = ucifen(moves).f
      entry.target.append(root)
      const board = new ChessilBoard(root, {state: () => ({fen, turn: fen.split(' ')[1], watcher: true, connected: false, finished: true}), readOnly: true, showContext: false})
      board.setOrientation(side)
      board.render(boardgen(fen), moves.split(' ').pop())
      root.removeAttribute('tabindex')
    }
  }, {rootMargin: '200px'})

  function historyRow(game) {
    const row = make('li', 'history-game'), link = make('a', 'history-link'), board = make('span', 'live-board history-board')
    const frame = make('span', 'live-board-frame'), main = make('span', 'history-main'), players = make('span', 'history-rival')
    row.dataset.outcome = game.outcome
    link.href = '/game/' + game.id + '?s=' + game.side
    link.setAttribute('aria-label', [text.outcome[game.outcome], text.versus, rival(game), day(game.date)].join(' '))
    board.setAttribute('aria-hidden', 'true')
    frame.game = game
    board.append(frame)
    const name = make(game.linked ? 'a' : 'span', '', rival(game))
    if (game.linked) name.href = '/@/' + game.rival
    const side = make('i', 'history-side')
    side.dataset.side = game.side === 'w' ? 'b' : 'w'
    players.append(side, name, make('small', '', game.rivalRating ?? ''))
    main.append(players, make('small', '', text.states[game.state] + ' · ' + clock(game) + ' · ' + (game.rated ? text.ratedGame : text.casual)))
    const result = make('span', 'history-result')
    result.append(make('strong', '', text.outcome[game.outcome]))
    if (game.diff != null) result.append(make('small', '', game.rating + game.diff + ' (' + signed(game.diff) + ')'))
    const date = make('time', '', day(game.date))
    date.dateTime = game.date
    row.append(link, board, main, result, date)
    thumbnails.observe(frame)
    return row
  }

  async function loadGames(reset) {
    const current = ++request, list = field('games'), status = field('games-status'), more = field('more')
    if (reset) next = null
    more.disabled = true
    page.querySelector('.profile-history').setAttribute('aria-busy', 'true')
    try {
      const data = await get(api + '/games?filter=' + filter + (next ? '&before=' + next : ''))
      if (current !== request) return
      const rows = data.games.map(historyRow)
      if (reset) list.replaceChildren(...rows)
      else {
        list.append(...rows)
        rows[0]?.querySelector('.history-link').focus({preventScroll: true})
      }
      next = data.next
      more.textContent = text.more
      more.hidden = !next
      status.textContent = list.children.length ? '' : text.noGames
    } catch (_) {
      if (current !== request) return
      if (reset) list.replaceChildren()
      status.textContent = text.gamesError
      more.textContent = text.retry
      more.hidden = false
    } finally {
      if (current === request) {
        more.disabled = false
        page.querySelector('.profile-history').removeAttribute('aria-busy')
      }
    }
  }

  async function load() {
    field('error').hidden = true
    try {
      profile = await get(api)
      showIdentity()
      showRating()
      showCurve()
      showRecord()
      showFairPlay()
      showActive(profile.active)
    } catch (_) {
      field('error').hidden = false
    } finally { page.removeAttribute('aria-busy') }
  }

  async function refresh() {
    if (document.hidden || !profile) return
    try {
      const {active} = await get(api + '/active')
      const ended = profile.active.some(game => !active.some(other => other.id === game.id))
      profile.active = active
      showActive(active)
      // A finished game changes the rating, the results and the first history page.
      if (ended) setTimeout(() => { load(); loadGames(true) }, 2000)
    } catch (_) { /* The next refresh retries; live boards show their own state. */ }
  }

  page.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    if (filter === button.dataset.filter) return
    filter = button.dataset.filter
    page.querySelectorAll('[data-filter]').forEach(other => other.setAttribute('aria-pressed', String(other === button)))
    loadGames(true)
  }))
  field('more').addEventListener('click', () => loadGames(!field('games').children.length))
  field('retry').addEventListener('click', load)
  field('invite').addEventListener('click', async event => {
    const button = event.currentTarget, status = field('invite-status')
    button.disabled = true
    try {
      const response = await fetch('/game-invites', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({action: 'send', username: profile.username})})
      const result = await response.json()
      if (!response.ok) throw Error(result.error)
      status.textContent = text.invited
      // The games menu keeps the open challenge alive once it knows about it.
      window.dispatchEvent(new Event('chessil:notify'))
    } catch (error) {
      status.textContent = error.message
      button.disabled = false
    }
  })
  let width = 0
  new ResizeObserver(([entry]) => {
    if (profile && Math.round(entry.contentRect.width) !== width) showCurve()
    width = Math.round(entry.contentRect.width)
  }).observe(field('curve'))
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('chessil:notify', refresh)
  setInterval(refresh, 15000)
  load()
  loadGames(true)
})
