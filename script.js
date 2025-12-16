/* ======================= Shared Keys ======================= */
const USERS_KEY = 'sats_users';  // sessionStorage - يتمسح عند إغلاق المتصفح
const ATT_KEY = 'sats_attendance';  // localStorage - يبقى دائماً
const CURR_KEY = 'sats_current_user';
/* ======================= Utilities ======================= */
function loadJSON(key) {
    try {
        // الطلاب في sessionStorage، الباقي في localStorage
        const storage = key === USERS_KEY ? sessionStorage : localStorage;
        return JSON.parse(storage.getItem(key)) || [];
    }
    catch(e) { return []; }
}
function saveJSON(key, val) {
    // الطلاب في sessionStorage، الباقي في localStorage
    const storage = key === USERS_KEY ? sessionStorage : localStorage;
    storage.setItem(key, JSON.stringify(val));
}
function setCurrentUser(user) {
    sessionStorage.setItem(CURR_KEY, JSON.stringify(user));
    updateUIForUser();
}
function getCurrentUser() {
    try { return JSON.parse(sessionStorage.getItem(CURR_KEY)); }
    catch(e) { return null; }
}
function clearCurrentUser() {
    sessionStorage.removeItem(CURR_KEY);
    updateUIForUser();
}
// مثال على Arrow Function
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* ======================= UI Initialization ======================= */
document.addEventListener('DOMContentLoaded', () => {
    updateUIForUser();
    attachPageHandlers();
    if (document.getElementById('calendarGrid')) initCalendar();
    if (document.getElementById('historyTable')) renderHistoryTable();
    if (document.getElementById('class_code')) loadCoursesDropdown();
});
/* ======================= Navbar ======================= */
function updateUIForUser() {
    const user = getCurrentUser();

    const ui = document.getElementById('currentUserInfo');
    if(ui) ui.textContent = user ? `Logged in as ${user.name} (ID: ${user.sid})`
                                 : 'You are not registered. Please register first.';

    const historyUser = document.getElementById('historyUser');
    if(historyUser) historyUser.textContent = user ? `Records for ${user.name} (ID: ${user.sid})`
                                                    : 'No user logged in.';

    initRegisterCourseUI();
    loadCoursesDropdown();
}
/* ======================= Load Courses Dropdown ======================= */
function loadCoursesDropdown() {
    const select = document.getElementById('class_code');
    if(!select) return;
    
    const user = getCurrentUser();
    if(!user) { select.innerHTML = '<option value="">Please register first</option>'; return; }

    const users = loadJSON(USERS_KEY);
    const fullUser = users.find(u=>u.sid===user.sid);
    const courses = (fullUser && fullUser.courses) ? fullUser.courses : [];

    select.innerHTML = '<option value="">-- Select Course --</option>';
    courses.forEach(c => {
        const option = document.createElement('option');
        option.value = c.classCode;
        option.textContent = `${c.classCode} - ${c.name} (${c.day} ${c.time||''})`;
        option.dataset.time = c.time || '';
        select.appendChild(option);
    });
}
/* ======================= Register & Check-in ======================= */
function attachPageHandlers() {
    const registerForm = document.getElementById('registerForm');
    if(registerForm){
        registerForm.addEventListener('submit', e=>{
            e.preventDefault();
            const name = document.getElementById('r_name').value.trim();
            const sid  = document.getElementById('r_sid').value.trim();
            const email= document.getElementById('r_email').value.trim();
            const pass = document.getElementById('r_pass').value;
            if(!name||!sid||!email||!pass){ alert('Fill all fields'); return; }

            const users = loadJSON(USERS_KEY);
            if(users.some(u=>u.sid===sid)){ alert('Student ID exists'); return; }

            const tempCourses = window.__tempCoursesForRegister || [];
            const user={name,sid,email,pass,courses: tempCourses};
            users.push(user);
            saveJSON(USERS_KEY,users);
            setCurrentUser({name,sid,email});
            
            const msg=document.getElementById('registerMsg');
            if(msg) msg.textContent='Registration successful — you are now logged in.';

            window.__tempCoursesForRegister = [];
            renderCourseList();
        });
    }
    const checkForm = document.getElementById('checkForm');
    if(checkForm){
        checkForm.addEventListener('submit', e=>{
e.preventDefault();
            const user = getCurrentUser();
            if(!user){ alert('Please register first'); location.href='register.html'; return; }

            const classCode = document.getElementById('class_code').value.trim();
            if(!classCode){ alert('Please select a course'); return; }

            const users = loadJSON(USERS_KEY);
            const fullUser = users.find(u=>u.sid===user.sid) || {};
            const courses = fullUser.courses || [];
            const selectedCourse = courses.find(c => c.classCode === classCode);
            
            if(!selectedCourse){ alert('Course not found'); return; }

            // Check attendance with Absent logic
            let status = 'Present';
            const now = new Date();

            if(selectedCourse.time) {
                const [hours, minutes] = selectedCourse.time.split(':');
                const courseDayMap = { 'Sunday':0,'Sun':0,'Monday':1,'Mon':1,'Tuesday':2,'Tue':2,'Wednesday':3,'Wed':3,'Thursday':4,'Thu':4,'Friday':5,'Fri':5,'Saturday':6,'Sat':6 };
                const courseDay = courseDayMap[selectedCourse.day];

                // Check if today is the course day
                const todayDay = now.getDay();
                const isCourseDay = courseDay === todayDay;

                if (!isCourseDay) {
                    alert(`Today is not ${selectedCourse.day}. Cannot check attendance for this course.`);
                    return;
                }

                // Create course start time for today
                let courseStart = new Date(now);
                courseStart.setHours(parseInt(hours), parseInt(minutes), 0, 0);

                const diffMinutes = (now - courseStart) / 60000;

                // Cannot register if lecture hasn't started yet (more than 15 minutes early)
                if (diffMinutes < -15) {
                    alert(`Cannot register yet. Lecture hasn't started.`);
                    return;
                }

                // Mark as Absent if more than 15 minutes late
                if (diffMinutes > 15) {
                    status = 'Absent';
                    alert(`You are more than 15 minutes late. Marked as Absent.`);
                }
            }
            const lectureTopic = document.getElementById('security_q')?.value.trim() || '';
            const recs = loadJSON(ATT_KEY);
            recs.push({
                sid: user.sid,
                name: user.name,
                classCode: classCode,
                date: now.toISOString().split('T')[0],
                time: now.toLocaleTimeString(),
                status: status,
                lectureTopic: lectureTopic
            });

            saveJSON(ATT_KEY,recs);
            renderHistoryTable();
            
            const checkMsg = document.getElementById('checkMsg');
            if(checkMsg) checkMsg.textContent = status === 'Present'
                ? `Checked in at ${now.toLocaleTimeString()}`
                : `Marked as Absent - Late by more than 15 minutes`;
            
            if(document.getElementById('calendarGrid')) {
                loadAttendanceData();
                displayCalendar();
            }
            
            if(document.getElementById('checkForm')) document.getElementById('checkForm').reset();
            loadCoursesDropdown();
        });
    }

    const viewHistoryBtn = document.getElementById('viewHistoryBtn');
    if(viewHistoryBtn) viewHistoryBtn.addEventListener('click', ()=> location.href='history.html');


    const clearHistory = document.getElementById('clearHistory');
    if(clearHistory) clearHistory.addEventListener('click', clearMyRecords);

    const contactForm = document.getElementById('contactForm');
    if(contactForm){
        contactForm.addEventListener('submit', e=>{
            e.preventDefault();
            const name = document.getElementById('c_name').value.trim();
            const email = document.getElementById('c_email').value.trim();
            const msg = document.getElementById('c_msg').value.trim();
            if(!name || !email || !msg){ alert('Please fill all fields'); return; }
            const contactMsg = document.getElementById('contactMsg');
            if(contactMsg) {
                contactMsg.textContent = 'Thank you for your message! We will get back to you soon.';
                contactMsg.style.color = '#28a745';
            }
            contactForm.reset();
        });
    }
}
/* ======================= Register Course UI ======================= */
function initRegisterCourseUI(){
    if(!document.getElementById('course_name')) return;
    if(!window.__tempCoursesForRegister) window.__tempCoursesForRegister = [];

    const addBtn = document.getElementById('addCourseBtn');
    const clearBtn = document.getElementById('clearCoursesBtn');

    addBtn.onclick = () => {
        const name = document.getElementById('course_name').value.trim();
        const code = document.getElementById('course_code').value.trim();
        const day  = document.getElementById('course_day').value;
        const time = document.getElementById('course_time').value || '';

        if(!name || !code){ alert('Enter course name and class code'); return; }

        if(window.__tempCoursesForRegister.some(c=>c.classCode.toLowerCase()===code.toLowerCase())){
            alert('This class code is already in your list.'); return;
        }

        window.__tempCoursesForRegister.push({ name, classCode: code, day, time });
        document.getElementById('course_name').value='';
        document.getElementById('course_code').value='';
        document.getElementById('course_time').value='';
        renderCourseList();
    };

    clearBtn.onclick = () => {
        if(!confirm('Clear all courses in the list?')) return;
        window.__tempCoursesForRegister = [];
        renderCourseList();
    };

    renderCourseList();
}
function renderCourseList(){
    const ul = document.getElementById('courseList');
    if(!ul) return;
    ul.innerHTML = '';
    const list = window.__tempCoursesForRegister || [];

    if(list.length===0){ ul.innerHTML = '<li class="muted">No courses added yet</li>'; return; }

    list.forEach((c, idx) => {
        const li = document.createElement('li');
        li.style.padding = '8px 6px';
        li.style.borderBottom = '1px solid #eee';
        li.innerHTML = `<span><strong>${escapeHtml(c.classCode)}</strong> — ${escapeHtml(c.name)} <small style="color:#666">(${c.day} ${c.time||''})</small></span>
                        <button data-idx="${idx}" class="btn-outline removeCourseBtn">Remove</button>`;
        ul.appendChild(li);
    });

    document.querySelectorAll('.removeCourseBtn').forEach(btn=>{
        btn.addEventListener('click', (e)=>{
            const idx = Number(btn.dataset.idx);
            window.__tempCoursesForRegister.splice(idx,1);
            renderCourseList();
        });
    });
}
/* ======================= History Table ======================= */
function renderHistoryTable(){
    const tbody=document.querySelector('#historyTable tbody');
    if(!tbody) return;
    tbody.innerHTML='';

    const user = getCurrentUser();
    if(!user){ tbody.innerHTML='<tr><td colspan="5">No user logged in</td></tr>'; return; }
    // Only show actual recorded attendance (no derived absences)
    const attendance = loadJSON(ATT_KEY).filter(r=>r.sid===user.sid);
    attendance.sort((a,b)=>{
        const da = new Date(a.date + 'T' + (a.time||'00:00:00'));
        const db = new Date(b.date + 'T' + (b.time||'00:00:00'));
        return db - da;
    });

    if(attendance.length===0){ tbody.innerHTML='<tr><td colspan="5">No records yet</td></tr>'; return; }

    attendance.forEach(r=>{
        const tr=document.createElement('tr');
        const statusColor = r.status === 'Present' ? '#28a745' : '#dc3545';
        const statusText = r.status === 'Present' ? 'Present' : 'Absent';
        tr.innerHTML=`<td>${r.date}</td><td>${r.time||'-'}</td><td>${escapeHtml(r.classCode)}</td><td>${escapeHtml(r.lectureTopic||'-')}</td><td style="color:${statusColor};font-weight:bold;">${statusText}</td>`;
        tbody.appendChild(tr);
    });
}
function clearMyRecords() {
    if(!confirm('Clear your attendance records for this account?')) return;
    const user = getCurrentUser(); if(!user) return alert('No user logged in');
    const all = loadJSON(ATT_KEY).filter(r => r.sid !== user.sid);
    saveJSON(ATT_KEY, all);
    renderHistoryTable(); alert('Your records cleared.');
}
/* ======================= Calendar ======================= */
let currentDate = new Date();
let attendanceRecords = [];
const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const dayNames = ['Sat','Sun','Mon','Tue','Wed','Thu','Fri'];

function initCalendar(){
    loadAttendanceData();
    displayCalendar();
    setupCalendarEventListeners();
}
function loadAttendanceData(){ attendanceRecords = loadJSON(ATT_KEY); }

function setupCalendarEventListeners(){
    const prev=document.getElementById('prevMonth');
    const next=document.getElementById('nextMonth');
    if(prev) prev.addEventListener('click',()=>changeMonth(-1));
    if(next) next.addEventListener('click',()=>changeMonth(1));
}
function displayCalendar(){
    const grid=document.getElementById('calendarGrid');
    if(!grid) return;
    
    const monthHeading=document.getElementById('currentMonth');
    if(monthHeading) monthHeading.textContent=`${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;

    const firstDay=new Date(currentDate.getFullYear(),currentDate.getMonth(),1);
    const lastDay=new Date(currentDate.getFullYear(),currentDate.getMonth()+1,0);
    const startingDay=firstDay.getDay();
    const daysInMonth=lastDay.getDate();
    const today=new Date();
    const todayIso = today.toISOString().split('T')[0];
    const isCurrentMonth = today.getMonth()===currentDate.getMonth() && today.getFullYear()===currentDate.getFullYear();

    let html='';
    dayNames.forEach(d=>html+=`<div class="calendar-header">${d}</div>`);
    for(let i=0;i<startingDay;i++) html+='<div class="calendar-day"></div>';

    const user=getCurrentUser();
    if(!user) {
        for(let day=1;day<=daysInMonth;day++){
            const dateStr=formatDate(currentDate.getFullYear(),currentDate.getMonth(),day);
            const className = dateStr === todayIso ? 'calendar-day today' : 'calendar-day';
            html+=`<div class="${className}"><span class="day-number">${day}</span></div>`;
        }
        grid.innerHTML=html;
        return;
    }
    const users = loadJSON(USERS_KEY);
    const fullUser = users.find(u=>u.sid===user.sid);
    const courses = (fullUser && fullUser.courses) || [];

    for(let day=1;day<=daysInMonth;day++){
        const dateStr=formatDate(currentDate.getFullYear(),currentDate.getMonth(),day);
        const dayRecs = attendanceRecords.filter(r=>r.sid===user.sid && r.date===dateStr);
        
        let className='calendar-day';
        if(dateStr === todayIso) className+=' today';
        
        let content = `<span class="day-number">${day}</span>`;
        
        dayRecs.forEach(r=>{
            const statusClass = r.status === 'Present' ? 'present' : 'absent';
            const icon = r.status === 'Present' ? '✓' : '✗';
            const course = courses.find(c => c.classCode === r.classCode);
            const courseName = course ? course.name : r.classCode;
            content += `<div class="course-item ${statusClass}">${icon} ${escapeHtml(courseName)}</div>`;
        });
        html+=`<div class="${className}" data-date="${dateStr}">${content}</div>`;
    }
    grid.innerHTML=html;
}
function formatDate(y,m,d){ return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
function changeMonth(dir){ currentDate.setMonth(currentDate.getMonth()+dir); displayCalendar(); }