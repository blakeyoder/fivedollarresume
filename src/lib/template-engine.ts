import { ResumeJSON } from '@/types/resume'

export function generateResumeHTML(resumeData: ResumeJSON, templateId: string = 'default'): string {
  switch (templateId) {
    case 'default':
      return generateDefaultTemplate(resumeData)
    default:
      return generateDefaultTemplate(resumeData)
  }
}

function generateDefaultTemplate(resume: ResumeJSON): string {
  const { basics, summary, skills, work, education, certifications } = resume

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Resume - ${basics.name}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Arial', 'Helvetica', sans-serif;
            font-size: 11px;
            line-height: 1.4;
            color: #333;
            background: white;
            padding: 0.5in;
        }
        
        .header {
            text-align: center;
            margin-bottom: 20px;
            padding-bottom: 15px;
            border-bottom: 2px solid #2c3e50;
        }
        
        .name {
            font-size: 24px;
            font-weight: bold;
            color: #2c3e50;
            margin-bottom: 5px;
        }
        
        .headline {
            font-size: 14px;
            color: #7f8c8d;
            margin-bottom: 8px;
        }
        
        .contact-info {
            font-size: 10px;
            color: #555;
        }
        
        .contact-info span {
            margin: 0 8px;
        }
        
        .section {
            margin-bottom: 18px;
        }
        
        .section-title {
            font-size: 13px;
            font-weight: bold;
            color: #2c3e50;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 8px;
            padding-bottom: 3px;
            border-bottom: 1px solid #bdc3c7;
        }
        
        .summary {
            text-align: justify;
            line-height: 1.5;
            color: #444;
        }
        
        .skills-list {
            display: flex;
            flex-wrap: wrap;
            gap: 5px;
        }
        
        .skill-item {
            background: #ecf0f1;
            padding: 3px 8px;
            border-radius: 3px;
            font-size: 10px;
            color: #2c3e50;
        }
        
        .experience-item {
            margin-bottom: 15px;
        }
        
        .job-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            margin-bottom: 5px;
        }
        
        .job-title {
            font-weight: bold;
            color: #2c3e50;
            font-size: 12px;
        }
        
        .company {
            color: #3498db;
            font-weight: 500;
        }
        
        .duration {
            font-size: 10px;
            color: #7f8c8d;
            white-space: nowrap;
        }
        
        .location {
            font-size: 10px;
            color: #95a5a6;
            margin-top: 2px;
        }
        
        .bullets {
            margin-top: 8px;
        }
        
        .bullet {
            margin-bottom: 3px;
            padding-left: 12px;
            position: relative;
        }
        
        .bullet::before {
            content: "•";
            position: absolute;
            left: 0;
            color: #3498db;
            font-weight: bold;
        }
        
        .education-item {
            margin-bottom: 10px;
        }
        
        .degree {
            font-weight: bold;
            color: #2c3e50;
        }
        
        .institution {
            color: #3498db;
            margin-top: 2px;
        }
        
        .cert-list {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }
        
        .cert-item {
            background: #e8f5e8;
            padding: 4px 10px;
            border-radius: 4px;
            border-left: 3px solid #27ae60;
            font-size: 10px;
        }
        
        @media print {
            body {
                padding: 0.3in;
            }
            
            .section {
                break-inside: avoid;
            }
            
            .experience-item {
                break-inside: avoid;
            }
        }
        
        .watermark {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%) rotate(-45deg);
            font-size: 48px;
            color: rgba(0, 0, 0, 0.1);
            z-index: 1000;
            pointer-events: none;
            user-select: none;
            font-weight: bold;
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="name">${escapeHtml(basics.name)}</div>
        ${basics.headline ? `<div class="headline">${escapeHtml(basics.headline)}</div>` : ''}
        <div class="contact-info">
            ${basics.email ? `<span>${escapeHtml(basics.email)}</span>` : ''}
            ${basics.phone ? `<span>${escapeHtml(basics.phone)}</span>` : ''}
            ${basics.location ? `<span>${escapeHtml(basics.location)}</span>` : ''}
            ${basics.links?.map(link => `<span>${escapeHtml(link)}</span>`).join('') || ''}
        </div>
    </div>

    ${summary ? `
    <div class="section">
        <div class="section-title">Professional Summary</div>
        <div class="summary">${escapeHtml(summary)}</div>
    </div>
    ` : ''}

    ${skills && skills.length > 0 ? `
    <div class="section">
        <div class="section-title">Technical Skills</div>
        <div class="skills-list">
            ${skills.map(skill => `<span class="skill-item">${escapeHtml(skill)}</span>`).join('')}
        </div>
    </div>
    ` : ''}

    ${work && work.length > 0 ? `
    <div class="section">
        <div class="section-title">Professional Experience</div>
        ${work.map(job => `
            <div class="experience-item">
                <div class="job-header">
                    <div>
                        <div class="job-title">${escapeHtml(job.position)}</div>
                        <div class="company">${escapeHtml(job.company)}</div>
                        ${job.location ? `<div class="location">${escapeHtml(job.location)}</div>` : ''}
                    </div>
                    <div class="duration">
                        ${job.start || 'Present'} - ${job.end || 'Present'}
                    </div>
                </div>
                ${job.bullets && job.bullets.length > 0 ? `
                <div class="bullets">
                    ${job.bullets.map(bullet => `<div class="bullet">${escapeHtml(bullet)}</div>`).join('')}
                </div>
                ` : ''}
            </div>
        `).join('')}
    </div>
    ` : ''}

    ${education && education.length > 0 ? `
    <div class="section">
        <div class="section-title">Education</div>
        ${education.map(edu => `
            <div class="education-item">
                <div class="degree">${escapeHtml(edu.degree || '')}</div>
                <div class="institution">${escapeHtml(edu.institution)}</div>
                ${edu.start && edu.end ? `<div class="duration">${edu.start} - ${edu.end}</div>` : ''}
            </div>
        `).join('')}
    </div>
    ` : ''}

    ${certifications && certifications.length > 0 ? `
    <div class="section">
        <div class="section-title">Certifications</div>
        <div class="cert-list">
            ${certifications.map(cert => `<div class="cert-item">${escapeHtml(cert)}</div>`).join('')}
        </div>
    </div>
    ` : ''}
</body>
</html>
  `.trim()
}

function escapeHtml(text: string): string {
  const div = { innerHTML: '' } as any
  div.textContent = text
  return div.innerHTML || text.replace(/[&<>"']/g, (char: string) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }
    return entities[char] || char
  })
}