/**
 * Format date to lowercase format: "wed nov 17, 2025"
 */
export function formatDateLowercase(date: Date | string): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
  
  const day = days[dateObj.getDay()]
  const month = months[dateObj.getMonth()]
  const dayNum = dateObj.getDate()
  const year = dateObj.getFullYear()
  
  return `${day} ${month} ${dayNum}, ${year}`
}

/**
 * Convert YYYY-MM-DD string to Date object
 */
export function dateStringToDate(dateString: string): Date {
  return new Date(dateString + 'T00:00:00')
}

/**
 * Get today's date string in YYYY-MM-DD format
 */
export function getTodayDateString(): string {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}


