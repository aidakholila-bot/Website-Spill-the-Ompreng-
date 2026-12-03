(() => {
  'use strict';
  const CATS = {
  dugaan_keracunan: { label: 'Dugaan kasus keracunan', short: 'Dugaan keracunan', id: 'count-keracunan', css: 'cat-keracunan', color: '#d94c5f' },
  pemenuhan_gizi: { label: 'Ketidaksesuaian pemenuhan gizi', short: 'Pemenuhan gizi', id: 'count-gizi', css: 'cat-gizi', color: '#a17ac7' },
  menu_tidak_layak: { label: 'Menu kurang layak', short: 'Menu', id: 'count-menu', css: 'cat-menu', color: '#f28a43' },
  sanitasi_sppg: { label: 'Kebersihan & sanitasi SPPG', short: 'Kebersihan & sanitasi', id: 'count-sanitasi', css: 'cat-sanitasi', color: '#78a66b' },
  distribusi: { label: 'Distribusi buruk', short: 'Distribusi', id: 'count-distribusi', css: 'cat-distribusi', color: '#6e91ce' },
  lainnya: { label: 'Aduan lainnya', short: 'Lainnya', id: 'count-lainnya', css: 'cat-lainnya', color: '#9c938a' }
};
  const DEMO = {
    total: 120,
cats: {
  dugaan_keracunan: 34,
  pemenuhan_gizi: 27,
  menu_tidak_layak: 21,
  sanitasi_sppg: 17,
  distribusi: 13,
  lainnya: 8
}, 

months: [
  ['2026-01', 6],
  ['2026-02', 8],
  ['2026-03', 9],
  ['2026-04', 11],
  ['2026-05', 28],
  ['2026-06', 13],
  ['2026-07', 12],
  ['2026-08', 11],
  ['2026-09', 9],
  ['2026-10', 7],
  ['2026-11', 6]
].map(([month_key, total_reports]) => ({
  month_key,
  total_reports
})),
    regions: [ ['Banyumas','Jawa Tengah',31], ['Cilacap','Jawa Tengah',23], ['Purbalingga','Jawa Tengah',18], ['Banjarnegara','Jawa Tengah',13], ['Wilayah lainnya','Indonesia',35] ].map(([kabupaten_kota,provinsi,total_reports])=>({kabupaten_kota,provinsi,total_reports})),
    feed: [
  {
    id:'demo-1',
    category:'dugaan_keracunan',
    area_label:'Banyumas, Jawa Tengah',
    excerpt:'Sejumlah siswa mengeluhkan mual, pusing, dan muntah setelah mengonsumsi makanan program MBG yang dibagikan di sekolah. Pelapor meminta agar kualitas makanan dan penyebab keluhan tersebut segera diperiksa.',
    created_at:'2026-11-28T09:15:00+07:00',
    demo:true
  },

  {
    id:'demo-2',
    category:'pemenuhan_gizi',
    area_label:'Cilacap, Jawa Tengah',
    excerpt:'Pelapor menyampaikan bahwa menu yang diterima dinilai belum memenuhi kebutuhan gizi yang seharusnya, terutama karena porsi lauk dan sumber protein yang dianggap terlalu sedikit dibandingkan dengan komponen makanan lainnya.',
    created_at:'2026-11-26T10:30:00+07:00',
    demo:true
  },

  {
    id:'demo-3',
    category:'distribusi',
    area_label:'Purbalingga, Jawa Tengah',
    excerpt:'Makanan MBG dilaporkan datang terlambat sehingga sebagian siswa menerima makanan setelah waktu makan yang telah ditentukan. Pelapor meminta adanya evaluasi terhadap proses distribusi dari SPPG ke sekolah.',
    created_at:'2026-11-24T08:00:00+07:00',
    demo:true
  }
]
  };
  const $ = s => document.querySelector(s);
  const fmt = n => new Intl.NumberFormat('id-ID').format(Number(n || 0));
  let db = null, categoryChart = null, monthlyChart = null, feed = DEMO.feed.slice(), filter = 'all', live = false;

  function configured() {
    const c = window.APP_CONFIG || {};
    return !!(window.supabase && c.SUPABASE_URL && c.SUPABASE_ANON_KEY && !c.SUPABASE_URL.includes('YOUR-PROJECT') && !c.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE'));
  }
  function connection(on) {
    live = on;
    $('#connectionStatus').classList.toggle('demo', !on);
    $('#connectionText').textContent = on ? 'REAL-TIME AKTIF · SUPABASE' : 'MODE DEMO · DATA SIMULASI';
  }
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 3800);
  }
  function counts(total, map) {
    $('#totalReports').textContent = fmt(total);
    Object.entries(CATS).forEach(([key, c]) => { const el = document.getElementById(c.id); if (el) el.textContent = fmt(map[key] || 0); });
  }
  function regions(rows) {
    const wrap = $('#regionList'); wrap.innerHTML = '';
    if (!rows?.length) { const e = document.createElement('div'); e.className = 'empty-state'; e.textContent = 'Belum ada laporan berdasarkan wilayah.'; wrap.append(e); return; }
    const data = [...rows].sort((a,b)=>Number(b.total_reports)-Number(a.total_reports)).slice(0,5), max = Math.max(1,...data.map(x=>Number(x.total_reports)));
    data.forEach(x => {
      const row = document.createElement('div'); row.className = 'region-row';
      const name = document.createElement('span'); name.textContent = x.kabupaten_kota;
      const track = document.createElement('div'); track.className = 'region-track';
      const bar = document.createElement('i'); bar.style.width = `${Math.max(3,Number(x.total_reports)/max*100)}%`; track.append(bar);
      const number = document.createElement('b'); number.textContent = fmt(x.total_reports); row.append(name,track,number); wrap.append(row);
    });
  }
function charts(catMap, months) {
  if (!window.Chart) return;
  const keys = Object.keys(CATS);
  const common = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#211d1a',
        padding: 11
      }
    }
  };
  // GRAFIK PENGADUAN BERDASARKAN KATEGORI
  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart($('#categoryChart'), {
    type: 'bar',
    data: {
      labels: keys.map(key => CATS[key].short),
      datasets: [{
        data: keys.map(key => Number(catMap[key] || 0)),
        backgroundColor: keys.map(key => CATS[key].color),
        borderRadius: 7,
        borderSkipped: false,
        maxBarThickness: 38
      }]
    },
    options: {
      ...common,
      indexAxis: 'y',
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: '#f2eee9' },
          ticks: {
            color: '#958a81',
            font: { size: 9 }
          }
        },
        y: {
          reverse: true,
          grid: { display: false },
          ticks: {
            color: '#5e554e',
            font: { size: 10 }
          }
        }
      }
    }
  });
  // GRAFIK TREN PENGADUAN BULANAN
  const data = [...(months || [])]
    .sort((a, b) =>
      String(a.month_key).localeCompare(String(b.month_key))
    )
    .slice(-12);
  const labels = data.map(item => {
    const [year, month] = String(item.month_key).split('-');
    return new Intl.DateTimeFormat('id-ID', {
      month: 'short'
    }).format(
      new Date(Number(year), Number(month) - 1, 1)
    );
  });
  if (monthlyChart) monthlyChart.destroy();
  monthlyChart = new Chart($('#monthlyChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: data.map(item => Number(item.total_reports)),
        borderColor: '#f36b21',
        backgroundColor: 'rgba(243,107,33,.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
        pointBackgroundColor: '#f36b21',
        borderWidth: 2
      }]
    },
    options: {
      ...common,
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: '#958a81',
            font: { size: 9 }
          }
        },
        y: {
          beginAtZero: true,
          grid: { color: '#f2eee9' },
          ticks: {
            color: '#958a81',
            precision: 0,
            font: { size: 9 }
          }
        }
      }
    }
  });
}
  function ago(value) {
    const d = new Date(value); if (Number.isNaN(d.getTime())) return 'Waktu tidak tersedia';
    const s = Math.max(0,Math.floor((Date.now()-d.getTime())/1000));
    if(s<60)return 'Baru saja'; if(s<3600)return `${Math.floor(s/60)} menit lalu`; if(s<86400)return `${Math.floor(s/3600)} jam lalu`; if(s<604800)return `${Math.floor(s/86400)} hari lalu`;
    return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric'}).format(d);
  }
  function renderFeed() {
    const list = $('#timelineFeed'), rows = feed.filter(x=>filter==='all'||x.category===filter); list.innerHTML='';
    if(!rows.length){const e=document.createElement('div');e.className='empty-state';e.textContent='Belum ada laporan publik pada kategori ini.';list.append(e);}
    rows.forEach(x=>{
      const c=CATS[x.category]||CATS.lainnya, article=document.createElement('article'); article.className='feed-card';
      const top=document.createElement('div');top.className='feed-top'; const tag=document.createElement('span');tag.className=`feed-category ${c.css}`;tag.textContent=c.label.toUpperCase();
      const when=document.createElement('span');when.className='feed-time';when.textContent=x.demo?'Data simulasi':ago(x.created_at);top.append(tag,when);
      const text=document.createElement('p');text.className='feed-copy';text.textContent=x.excerpt||'Ringkasan laporan tidak tersedia.';
      const meta=document.createElement('div');meta.className='feed-meta';const area=document.createElement('span');area.textContent=`⌖ ${x.area_label||'Wilayah tidak dicantumkan'}`;const status=document.createElement('span');status.textContent=x.demo?'◷ Ilustrasi tampilan':'◈ Ditinjau untuk publikasi';meta.append(area,status);article.append(top,text,meta);list.append(article);
    });
    $('#publicFeedCount').textContent=fmt(rows.length);
  }
  function demo() { connection(false); counts(DEMO.total,DEMO.cats); regions(DEMO.regions); charts(DEMO.cats,DEMO.months); feed=DEMO.feed.slice(); renderFeed(); }

  async function refresh() {
    if (!db) return;
    const results = await Promise.all([
      db.from('report_stats_totals').select('total_reports').eq('id',1).maybeSingle(),
      db.from('report_stats_categories').select('category,total_reports'),
      db.from('report_stats_monthly').select('month_key,total_reports').order('month_key'),
      db.from('report_stats_regions').select('kabupaten_kota,provinsi,total_reports').order('total_reports',{ascending:false}).limit(10),
      db.from('public_timeline').select('id,category,area_label,excerpt,created_at').order('created_at',{ascending:false}).limit(30)
    ]);
    const error=results.find(r=>r.error); if(error) throw error.error;
    const cat={}; (results[1].data||[]).forEach(r=>cat[r.category]=Number(r.total_reports||0));
    counts(results[0].data?.total_reports||0,cat); regions(results[3].data||[]); charts(cat,results[2].data||[]);
    feed=(results[4].data||[]).map(x=>({...x,demo:false})); renderFeed();
  }
  function subscribe() {
    return db.channel('spill-the-ompreng-live')
      .on('postgres_changes',{event:'*',schema:'public',table:'report_stats_totals'},()=>refresh().catch(console.error))
      .on('postgres_changes',{event:'*',schema:'public',table:'report_stats_categories'},()=>refresh().catch(console.error))
      .on('postgres_changes',{event:'*',schema:'public',table:'report_stats_regions'},()=>refresh().catch(console.error))
      .on('postgres_changes',{event:'*',schema:'public',table:'report_stats_monthly'},()=>refresh().catch(console.error))
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'public_timeline'},()=>refresh().catch(console.error))
      .subscribe(status=>{if(status==='SUBSCRIBED')connection(true);if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')connection(false);});
  }
  function keywordCategory(text) {
    const t=text.toLowerCase(), rules=[
      ['dugaan_keracunan',['keracunan','mual','muntah','diare','sakit perut','pusing setelah makan']],
      ['sanitasi_sppg',['kotor','lalat','kecoa','sanitasi','bau busuk','air kotor','dapur kotor','tidak higienis']],
      ['distribusi',['terlambat','telat','tidak dibagikan','belum datang','jumlah kurang','distribusi','pengiriman']],
      ['pemenuhan_gizi',['gizi','protein','kalori','porsi','tidak sesuai kebutuhan','nutrisi']],
      ['menu_tidak_layak',['basi','busuk','berjamur','mentah','menu tidak layak','rasa aneh','kedaluwarsa']]
    ];
    for(const [cat,words] of rules)if(words.some(w=>t.includes(w)))return {category:cat,confidence:.56,source:'rules-fallback'};
    return {category:'lainnya',confidence:.35,source:'rules-fallback'};
  }
  async function classify(text) {
    if(!db)return keywordCategory(text);
    try{const {data,error}=await db.functions.invoke('classify-report',{body:{narrative:text}});if(error)throw error;if(!data||!CATS[data.category])throw new Error('Respons AI tidak sesuai.');return {...data,source:'ai'};}
    catch(e){console.warn('AI tidak tersedia; gunakan pencocokan kata kunci.',e);return keywordCategory(text);}
  }
  const files = () => Array.from($('#evidence').files||[]);
  async function uploadEvidence(items,id) {
    const paths=[];
    for(const file of items){const ext=file.name.includes('.')?file.name.split('.').pop().toLowerCase():'file';const path=`${id}/${crypto.randomUUID()}.${ext}`;const {error}=await db.storage.from(window.APP_CONFIG.EVIDENCE_BUCKET||'evidence-private').upload(path,file,{upsert:false,contentType:file.type});if(error)throw error;paths.push(path);}
    return paths;
  }
  async function submit(event) {
    event.preventDefault(); const form=event.currentTarget; if(!form.reportValidity())return; if(!$('#consent').checked){toast('Centang pernyataan sebelum mengirim laporan.');return;}
    const selected=files(),max=10*1024*1024,types=['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'];
    const invalid=selected.find(f=>f.size>max||!types.includes(f.type));if(invalid){toast(`File ${invalid.name} tidak sesuai format atau melebihi 10 MB.`);return;}
    const button=$('#submitBtn'),feedback=$('#formFeedback');button.disabled=true;button.textContent='Memproses laporan…';feedback.textContent='';feedback.classList.remove('error');
    try{
      const f=new FormData(form),story=String(f.get('story')||'').trim(),chosen=String(f.get('category')||'auto');
      const result=chosen==='auto'?await classify(story):{category:chosen,confidence:1,source:'manual'};const id=crypto.randomUUID();
      const payload={id,category:CATS[result.category]?result.category:'lainnya',category_source:result.source||'manual',ai_confidence:Number(result.confidence||0),sppg_name:String(f.get('sppgName')||'').trim(),kecamatan:String(f.get('district')||'').trim(),kabupaten_kota:String(f.get('city')||'').trim(),provinsi:String(f.get('province')||'').trim(),incident_date:String(f.get('incidentDate')||''),narrative:story,reporter_name:String(f.get('reporterName')||'').trim(),status:'received'};
      if(!live||!db){feedback.textContent=`SIMULASI: kategori yang disarankan — ${CATS[payload.category].label}. Laporan tidak dikirim atau disimpan ke server.`;toast('Mode demo: formulir berhasil diuji, tetapi belum tersimpan ke server.');form.reset();$('#province').value='Jawa Tengah';$('#fileList').innerHTML='';$('#charCount').textContent='0/5000';return;}
      payload.evidence_paths=await uploadEvidence(selected,id);
      const {error}=await db.from('report_submissions').insert(payload);if(error)throw error;
      const source=result.source==='ai'?'AI':result.source==='rules-fallback'?'pencocokan kata kunci (perlu dicek)':'pilihan pelapor';
      feedback.textContent=`Laporan berhasil dikirim. Kategori: ${CATS[payload.category].label} · Kategori dari ${source}. Tim pengelola akan meninjau laporan.`;toast('Laporan berhasil dikirim. Terima kasih sudah ikut mengawasi!');form.reset();$('#province').value='Jawa Tengah';$('#fileList').innerHTML='';$('#charCount').textContent='0/5000';await refresh();
    }catch(e){console.error(e);feedback.textContent='Laporan belum berhasil dikirim. Periksa koneksi dan konfigurasi backend, lalu coba lagi.';feedback.classList.add('error');toast('Pengiriman gagal. Laporan belum tersimpan.');}
    finally{button.disabled=false;button.innerHTML='Kirim Pengaduan <span>↗</span>';}
  }
  function setup() {
    $('#currentYear').textContent=new Date().getFullYear();const now=new Date(),local=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);$('#incidentDate').max=local;$('#incidentDate').value=local;
    $('#mobileMenuBtn').addEventListener('click',()=>{const nav=$('#mainNav'),open=nav.classList.toggle('open');$('#mobileMenuBtn').setAttribute('aria-expanded',String(open));$('#mobileMenuBtn').textContent=open?'×':'☰';});
    document.querySelectorAll('.main-nav a').forEach(a=>a.addEventListener('click',()=>{$('#mainNav').classList.remove('open');$('#mobileMenuBtn').setAttribute('aria-expanded','false');$('#mobileMenuBtn').textContent='☰';}));
    $('#story').addEventListener('input',e=>$('#charCount').textContent=`${e.target.value.length}/5000`);
    $('#category').addEventListener('change',e=>$('#aiHint').textContent=e.target.value==='auto'?'AI mengusulkan kategori berdasarkan kronologi. Hasil kategorisasi tetap perlu ditinjau manusia.':'Kategori dipilih secara manual. Pengelola tetap akan meninjau isi laporan.');
    $('#evidence').addEventListener('change',()=>{const box=$('#fileList');box.innerHTML='';files().forEach(f=>{const chip=document.createElement('span');chip.className='file-chip';chip.textContent=`${f.name} · ${(f.size/1024/1024).toFixed(1)} MB`;box.append(chip);});});
    $('#reportForm').addEventListener('submit',submit);$('#timelineFilter').addEventListener('change',e=>{filter=e.target.value;renderFeed();});
  }
  document.addEventListener('DOMContentLoaded',async()=>{
    setup();
    if(!configured()){demo();return;}
    try{db=window.supabase.createClient(window.APP_CONFIG.SUPABASE_URL,window.APP_CONFIG.SUPABASE_ANON_KEY);await refresh();subscribe();connection(true);}
    catch(e){console.error('Supabase connection failed:',e);db=null;demo();toast('Backend belum dapat dihubungkan. Website berjalan dalam mode demo.');}
  });
})();
