document.querySelectorAll('[data-copy]').forEach(button => {
  const block = document.getElementById(button.dataset.copy);
  const status = button.nextElementSibling;
  button.hidden = false;
  button.addEventListener('click', async () => {
    const text = Array.from(block.querySelectorAll('p'), p => p.textContent).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Bio copied.';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(block);
      status.textContent = 'Bio selected. Use ⌘C or Ctrl+C to copy.';
    }
  });
});
