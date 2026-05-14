<script>
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';

  onMount(() => {
    // In production: check session, redirect to /inbox if authed
    goto('/login');
  });
</script>
